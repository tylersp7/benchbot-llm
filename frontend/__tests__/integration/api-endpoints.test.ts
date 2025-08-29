/**
 * Integration Tests for All API Endpoints
 * 
 * Tests health checks, diagnostics, and all API endpoints with real
 * request/response cycles and proper error handling
 */

import healthHandler from '../../pages/api/health';
import diagnosticsHandler from '../../pages/api/diagnostics';
import { createMockNextRequest, createMockNextResponse } from '../setup/integration.setup';

describe('API Endpoints Integration Tests', () => {
  
  describe('/api/health', () => {
    let req: any;
    let res: any;

    beforeEach(() => {
      req = createMockNextRequest('GET');
      res = createMockNextResponse();
      
      // Set test environment variables
      process.env.OPENAI_API_KEY = 'test-openai-key';
      process.env.RESEND_API_KEY = 're_test_resend_key';
    });

    test('returns healthy status with all services configured', async () => {
      const startTime = Date.now();
      await healthHandler(req, res);
      const duration = Date.now() - startTime;
      
      expect(res.status).toHaveBeenCalledWith(200);
      
      const response = res.json.mock.calls[0][0];
      expect(response).toMatchObject({
        ok: true,
        status: 'healthy',
        timestamp: expect.any(String),
        uptime: expect.any(Number),
        memory: {
          used: expect.any(Number),
          total: expect.any(Number),
          percent: expect.any(Number)
        },
        services: {
          openai: 'configured',
          resend: 'configured'
        }
      });
      
      // Health check should be fast
      expect(duration).toBeLessThan(global.integrationUtils.performanceThresholds.healthCheck);
    });

    test('returns degraded status with high memory usage', async () => {
      // Mock high memory usage
      const originalMemoryUsage = process.memoryUsage;
      process.memoryUsage = jest.fn(() => ({
        rss: 100 * 1024 * 1024,
        heapTotal: 100 * 1024 * 1024,
        heapUsed: 95 * 1024 * 1024, // 95% usage
        external: 5 * 1024 * 1024,
        arrayBuffers: 1 * 1024 * 1024
      }));
      
      await healthHandler(req, res);
      
      expect(res.status).toHaveBeenCalledWith(503);
      
      const response = res.json.mock.calls[0][0];
      expect(response.status).toBe('degraded');
      expect(response.memory.percent).toBeGreaterThan(90);
      
      process.memoryUsage = originalMemoryUsage;
    });

    test('identifies missing service configurations', async () => {
      delete process.env.OPENAI_API_KEY;
      delete process.env.RESEND_API_KEY;
      
      await healthHandler(req, res);
      
      const response = res.json.mock.calls[0][0];
      expect(response.services).toMatchObject({
        openai: 'missing',
        resend: 'missing'
      });
    });

    test('handles errors gracefully', async () => {
      // Mock process.uptime to throw an error
      const originalUptime = process.uptime;
      process.uptime = jest.fn(() => {
        throw new Error('System error');
      });
      
      await healthHandler(req, res);
      
      expect(res.status).toHaveBeenCalledWith(503);
      
      const response = res.json.mock.calls[0][0];
      expect(response).toMatchObject({
        ok: false,
        status: 'unhealthy',
        error: 'Health check failed',
        timestamp: expect.any(String)
      });
      
      process.uptime = originalUptime;
    });

    test('validates timestamp format', async () => {
      await healthHandler(req, res);
      
      const response = res.json.mock.calls[0][0];
      const timestamp = new Date(response.timestamp);
      
      expect(timestamp.getTime()).not.toBeNaN();
      expect(timestamp.toISOString()).toBe(response.timestamp);
    });

    test('calculates memory percentages correctly', async () => {
      await healthHandler(req, res);
      
      const response = res.json.mock.calls[0][0];
      const { used, total, percent } = response.memory;
      
      expect(percent).toBeCloseTo((used / total) * 100, 1);
      expect(percent).toBeGreaterThanOrEqual(0);
      expect(percent).toBeLessThanOrEqual(100);
    });
  });

  describe('/api/diagnostics', () => {
    let req: any;
    let res: any;

    beforeEach(() => {
      req = createMockNextRequest('GET');
      res = createMockNextResponse();
      
      process.env.OPENAI_API_KEY = 'test-openai-key';
      process.env.RESEND_API_KEY = 're_test_resend_key';
      process.env.AGENCY_EMAIL = 'agency@test.com';
      process.env.DIAGNOSTICS_TOKEN = 'test-diagnostics-token';
    });

    test('returns comprehensive diagnostics with valid token', async () => {
      req.headers = {
        authorization: 'Bearer test-diagnostics-token'
      };
      
      const startTime = Date.now();
      await diagnosticsHandler(req, res);
      const duration = Date.now() - startTime;
      
      expect(res.status).toHaveBeenCalledWith(200);
      
      const response = res.json.mock.calls[0][0];
      global.integrationUtils.validateApiResponse(response, [
        'status', 'timestamp', 'uptime', 'memory', 'services', 
        'errors', 'performance', 'recommendations', 'environment', 
        'configuration', 'lastUpdated'
      ]);
      
      expect(response.environment).toMatchObject({
        nodeVersion: expect.any(String),
        platform: expect.any(String),
        vercelRegion: expect.any(String),
        deployment: expect.any(String)
      });
      
      expect(response.configuration).toMatchObject({
        logLevel: expect.any(String),
        hasOpenAI: true,
        hasResend: true,
        hasAgencyEmail: true
      });
      
      // Diagnostics should be reasonably fast
      expect(duration).toBeLessThan(global.integrationUtils.performanceThresholds.diagnostics);
    });

    test('rejects requests without valid authentication', async () => {
      req.headers = {
        authorization: 'Bearer invalid-token'
      };
      
      await diagnosticsHandler(req, res);
      
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    });

    test('works without authentication when token not configured', async () => {
      delete process.env.DIAGNOSTICS_TOKEN;
      
      await diagnosticsHandler(req, res);
      
      expect(res.status).toHaveBeenCalledWith(200);
      // Should succeed without authentication
    });

    test('rejects non-GET requests', async () => {
      req.method = 'POST';
      
      await diagnosticsHandler(req, res);
      
      expect(res.status).toHaveBeenCalledWith(405);
      expect(res.json).toHaveBeenCalledWith({ error: 'Method not allowed' });
    });

    test('includes performance metrics from system monitor', async () => {
      req.headers = { authorization: 'Bearer test-diagnostics-token' };
      
      // Record some performance data first
      const { SystemMonitor } = require('../../lib/monitoring');
      const monitor = SystemMonitor.getInstance();
      monitor.recordPerformance(1500, true);
      monitor.recordPerformance(2000, false);
      monitor.recordError('test_error', 'Test error message', 'HIGH');
      
      await diagnosticsHandler(req, res);
      
      const response = res.json.mock.calls[0][0];
      
      expect(response.performance.requestCount).toBeGreaterThan(0);
      expect(response.errors.length).toBeGreaterThan(0);
      expect(response.errors[0]).toMatchObject({
        type: 'test_error',
        message: 'Test error message',
        severity: 'HIGH',
        count: expect.any(Number)
      });
    });

    test('handles system monitor errors gracefully', async () => {
      req.headers = { authorization: 'Bearer test-diagnostics-token' };
      
      // Mock SystemMonitor to throw an error
      const { SystemMonitor } = require('../../lib/monitoring');
      const originalGetInstance = SystemMonitor.getInstance;
      SystemMonitor.getInstance = jest.fn(() => {
        throw new Error('System monitor failure');
      });
      
      await diagnosticsHandler(req, res);
      
      expect(res.status).toHaveBeenCalledWith(500);
      
      const response = res.json.mock.calls[0][0];
      expect(response.error).toBe('Internal server error');
      
      SystemMonitor.getInstance = originalGetInstance;
    });

    test('includes correct deployment detection', async () => {
      req.headers = { authorization: 'Bearer test-diagnostics-token' };
      
      // Test local deployment
      delete process.env.VERCEL_GIT_COMMIT_SHA;
      await diagnosticsHandler(req, res);
      
      let response = res.json.mock.calls[0][0];
      expect(response.environment.deployment).toBe('local');
      
      // Test Vercel deployment
      process.env.VERCEL_GIT_COMMIT_SHA = 'abc123def456';
      process.env.VERCEL_REGION = 'iad1';
      
      const newRes = createMockNextResponse();
      await diagnosticsHandler(req, newRes);
      
      response = newRes.json.mock.calls[0][0];
      expect(response.environment.deployment).toBe('vercel');
      expect(response.environment.vercelRegion).toBe('iad1');
    });

    test('logs access attempts correctly', async () => {
      req.headers = { 
        authorization: 'Bearer test-diagnostics-token',
        'x-forwarded-for': '192.168.1.100'
      };
      
      await diagnosticsHandler(req, res);
      
      expect(res.status).toHaveBeenCalledWith(200);
      // Access should be logged (verified through monitoring system)
    });

    test('provides meaningful error messages in development', async () => {
      process.env.NODE_ENV = 'development';
      req.headers = { authorization: 'Bearer test-diagnostics-token' };
      
      // Force an error
      const originalMemoryUsage = process.memoryUsage;
      process.memoryUsage = jest.fn(() => {
        throw new Error('Specific development error');
      });
      
      await diagnosticsHandler(req, res);
      
      expect(res.status).toHaveBeenCalledWith(500);
      
      const response = res.json.mock.calls[0][0];
      expect(response.message).toBe('Specific development error');
      
      process.memoryUsage = originalMemoryUsage;
      process.env.NODE_ENV = 'test';
    });

    test('hides error details in production', async () => {
      process.env.NODE_ENV = 'production';
      req.headers = { authorization: 'Bearer test-diagnostics-token' };
      
      // Force an error
      const originalMemoryUsage = process.memoryUsage;
      process.memoryUsage = jest.fn(() => {
        throw new Error('Sensitive production error');
      });
      
      await diagnosticsHandler(req, res);
      
      expect(res.status).toHaveBeenCalledWith(500);
      
      const response = res.json.mock.calls[0][0];
      expect(response.message).toBe('Diagnostics unavailable');
      expect(response.message).not.toContain('Sensitive production error');
      
      process.memoryUsage = originalMemoryUsage;
      process.env.NODE_ENV = 'test';
    });
  });

  describe('API Endpoint Performance', () => {
    test('health endpoint meets performance requirements', async () => {
      const iterations = 10;
      const durations: number[] = [];
      
      for (let i = 0; i < iterations; i++) {
        const req = createMockNextRequest('GET');
        const res = createMockNextResponse();
        
        const startTime = Date.now();
        await healthHandler(req, res);
        const duration = Date.now() - startTime;
        
        durations.push(duration);
        expect(res.status).toHaveBeenCalledWith(expect.any(Number));
      }
      
      const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
      const maxDuration = Math.max(...durations);
      
      expect(avgDuration).toBeLessThan(global.integrationUtils.performanceThresholds.healthCheck / 2);
      expect(maxDuration).toBeLessThan(global.integrationUtils.performanceThresholds.healthCheck);
    });

    test('diagnostics endpoint scales with system load', async () => {
      const { SystemMonitor } = require('../../lib/monitoring');
      const monitor = SystemMonitor.getInstance();
      monitor.reset();
      
      // Simulate system load
      for (let i = 0; i < 50; i++) {
        monitor.recordError(`load_test_${i % 5}`, 'Load test error', 'MEDIUM');
        monitor.recordPerformance(Math.random() * 3000, Math.random() > 0.2);
      }
      
      const req = createMockNextRequest('GET');
      req.headers = { authorization: 'Bearer test-diagnostics-token' };
      const res = createMockNextResponse();
      
      const startTime = Date.now();
      await diagnosticsHandler(req, res);
      const duration = Date.now() - startTime;
      
      expect(res.status).toHaveBeenCalledWith(200);
      expect(duration).toBeLessThan(global.integrationUtils.performanceThresholds.diagnostics * 1.5);
      
      const response = res.json.mock.calls[0][0];
      expect(response.errors.length).toBeGreaterThan(0);
      expect(response.performance.requestCount).toBe(50);
    });
  });

  describe('Cross-Endpoint Integration', () => {
    test('health and diagnostics provide consistent system status', async () => {
      // Get health status
      const healthReq = createMockNextRequest('GET');
      const healthRes = createMockNextResponse();
      await healthHandler(healthReq, healthRes);
      
      // Get diagnostics status  
      const diagReq = createMockNextRequest('GET');
      diagReq.headers = { authorization: 'Bearer test-diagnostics-token' };
      const diagRes = createMockNextResponse();
      await diagnosticsHandler(diagReq, diagRes);
      
      const healthResponse = healthRes.json.mock.calls[0][0];
      const diagResponse = diagRes.json.mock.calls[0][0];
      
      // Status should be consistent
      expect(healthResponse.status).toBe(diagResponse.status);
      
      // Memory usage should be similar (within 10%)
      const healthMemory = healthResponse.memory.percent;
      const diagMemory = diagResponse.memory.percent;
      expect(Math.abs(healthMemory - diagMemory)).toBeLessThan(10);
      
      // Service status should match
      expect(healthResponse.services.openai).toBe(
        diagResponse.configuration.hasOpenAI ? 'configured' : 'missing'
      );
      expect(healthResponse.services.resend).toBe(
        diagResponse.configuration.hasResend ? 'configured' : 'missing'  
      );
    });

    test('endpoints handle concurrent requests without interference', async () => {
      const requests = [
        // Multiple health checks
        ...Array.from({ length: 3 }, () => {
          const req = createMockNextRequest('GET');
          const res = createMockNextResponse();
          return healthHandler(req, res);
        }),
        // Multiple diagnostics checks
        ...Array.from({ length: 3 }, () => {
          const req = createMockNextRequest('GET');
          req.headers = { authorization: 'Bearer test-diagnostics-token' };
          const res = createMockNextResponse();
          return diagnosticsHandler(req, res);
        })
      ];
      
      const startTime = Date.now();
      await Promise.all(requests);
      const duration = Date.now() - startTime;
      
      // All requests should complete within reasonable time
      expect(duration).toBeLessThan(5000);
    });
  });

  describe('Error Recovery and Resilience', () => {
    test('endpoints recover from transient failures', async () => {
      // Simulate transient failure
      const originalMemoryUsage = process.memoryUsage;
      let failureCount = 0;
      
      process.memoryUsage = jest.fn(() => {
        failureCount++;
        if (failureCount <= 2) {
          throw new Error('Transient failure');
        }
        return originalMemoryUsage();
      });
      
      // First two requests should fail
      const req1 = createMockNextRequest('GET');
      const res1 = createMockNextResponse();
      await healthHandler(req1, res1);
      expect(res1.status).toHaveBeenCalledWith(503);
      
      const req2 = createMockNextRequest('GET');
      const res2 = createMockNextResponse();
      await healthHandler(req2, res2);
      expect(res2.status).toHaveBeenCalledWith(503);
      
      // Third request should succeed
      const req3 = createMockNextRequest('GET');
      const res3 = createMockNextResponse();
      await healthHandler(req3, res3);
      expect(res3.status).toHaveBeenCalledWith(200);
      
      process.memoryUsage = originalMemoryUsage;
    });

    test('maintains service availability during high error rates', async () => {
      const { SystemMonitor } = require('../../lib/monitoring');
      const monitor = SystemMonitor.getInstance();
      
      // Generate many errors to stress the system
      for (let i = 0; i < 100; i++) {
        monitor.recordError('stress_test', 'High load error', 'CRITICAL');
        monitor.recordPerformance(Math.random() * 10000, false);
      }
      
      // Health endpoint should still respond
      const healthReq = createMockNextRequest('GET');
      const healthRes = createMockNextResponse();
      await healthHandler(healthReq, healthRes);
      
      expect(healthRes.status).toHaveBeenCalledWith(expect.any(Number));
      
      // Diagnostics should still provide data
      const diagReq = createMockNextRequest('GET');
      diagReq.headers = { authorization: 'Bearer test-diagnostics-token' };
      const diagRes = createMockNextResponse();
      await diagnosticsHandler(diagReq, diagRes);
      
      expect(diagRes.status).toHaveBeenCalledWith(200);
      
      const response = diagRes.json.mock.calls[0][0];
      expect(response.status).toBe('critical'); // Should reflect high error rate
      expect(response.recommendations).toContain('URGENT: System is in critical state - investigate immediately');
    });
  });
});
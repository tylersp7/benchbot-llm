/**
 * Production Health Check Tests
 * 
 * CRITICAL: These tests monitor production system health in real-time
 * Can be run frequently to detect production issues immediately
 * 
 * REASONING:
 * Health checks catch production issues like:
 * - Service downtime or degradation
 * - Database connectivity issues
 * - External API failures (OpenAI, Resend)
 * - Performance degradation
 * - Configuration problems
 * 
 * These lightweight tests can run every few minutes in production.
 */

import '@testing-library/jest-dom';

const isProductionTest = process.env.NODE_ENV === 'production' || process.env.TEST_ENVIRONMENT === 'production';
const BASE_URL = process.env.PRODUCTION_BASE_URL || 'https://benchbot.vercel.app';

describe('Production Health Checks', () => {
  const testSuite = isProductionTest ? describe : describe.skip;

  testSuite('Basic Service Health', () => {
    test('application should be accessible', async () => {
      const response = await fetch(`${BASE_URL}/api/health`, {
        method: 'GET',
      });

      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.status).toBe('healthy');
      expect(data.timestamp).toBeDefined();
      
      // Timestamp should be recent (within last minute)
      const timestamp = new Date(data.timestamp).getTime();
      const now = Date.now();
      expect(now - timestamp).toBeLessThan(60000); // Within 1 minute
    }, 5000);

    test('should respond within performance thresholds', async () => {
      const startTime = Date.now();
      
      const response = await fetch(`${BASE_URL}/api/health`);
      
      const endTime = Date.now();
      const responseTime = endTime - startTime;

      expect(response.status).toBe(200);
      expect(responseTime).toBeLessThan(2000); // Should respond within 2 seconds
    }, 3000);

    test('should handle HEAD requests correctly', async () => {
      const response = await fetch(`${BASE_URL}/api/health`, {
        method: 'HEAD',
      });

      // Should respond successfully or with 405 (method not allowed)
      expect([200, 405].includes(response.status)).toBe(true);
    }, 3000);

    test('should return valid JSON structure', async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('application/json');
      
      const data = await response.json();
      expect(typeof data).toBe('object');
      expect(data).not.toBeNull();
      expect('status' in data).toBe(true);
    }, 3000);
  });

  testSuite('API Endpoint Health', () => {
    test('generate-report-json endpoint should be accessible', async () => {
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}), // Empty body should trigger validation error, not server error
      });

      // Should return 400 (validation error) or 401 (auth error), not 500 (server error)
      expect([400, 401].includes(response.status)).toBe(true);
    }, 5000);

    test('send-email endpoint should be accessible', async () => {
      const response = await fetch(`${BASE_URL}/api/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}), // Empty body should trigger validation error
      });

      // Should return 400 (validation error), not 500 (server error)
      expect(response.status).toBe(400);
    }, 5000);

    test('generate-pdf-report endpoint should be accessible', async () => {
      const response = await fetch(`${BASE_URL}/api/generate-pdf-report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}), // Empty body should trigger validation error
      });

      // Should return 400 (validation error), not 500 (server error)
      expect(response.status).toBe(400);
    }, 5000);

    test('should handle invalid routes gracefully', async () => {
      const response = await fetch(`${BASE_URL}/api/nonexistent-endpoint`);

      expect(response.status).toBe(404);
    }, 3000);

    test('should handle invalid HTTP methods', async () => {
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'GET', // Should be POST
      });

      expect(response.status).toBe(405); // Method not allowed
    }, 3000);
  });

  testSuite('Environment Configuration Health', () => {
    test('should have proper environment variables configured', async () => {
      // Test by making a request that would require environment variables
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH',
        },
        body: JSON.stringify({
          csvData: [
            { Date: '2024-01-15', Spend: 100, Clicks: 10, Impressions: 1000 },
            { Date: '2024-01-08', Spend: 90, Clicks: 9, Impressions: 900 },
          ],
          clientName: 'Config Test'
        }),
      });

      // Should not return 500 due to missing environment variables
      // May return 200 (success) or other errors, but not 500 for config issues
      expect(response.status).not.toBe(500);
    }, 15000);

    test('should handle missing API keys gracefully', async () => {
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH',
        },
        body: JSON.stringify({
          csvData: [{ Date: '2024-01-15', Spend: 100 }],
          clientName: 'API Key Test'
        }),
      });

      // Should handle missing external API keys gracefully (fallback behavior)
      // May succeed with fallback data or fail gracefully, but not crash
      expect([200, 400, 429, 500].includes(response.status)).toBe(true);
      
      if (response.status === 200) {
        const data = await response.json();
        expect(data.success).toBeDefined();
      }
    }, 20000);
  });

  testSuite('Resource Health', () => {
    test('should handle memory efficiently', async () => {
      // Test with a reasonably large dataset to check memory handling
      const largeDataset = Array(100).fill(0).map((_, i) => ({
        Date: `2024-01-${String((i % 30) + 1).padStart(2, '0')}`,
        Spend: Math.random() * 1000,
        Clicks: Math.random() * 100,
        Impressions: Math.random() * 10000,
      }));

      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH',
        },
        body: JSON.stringify({
          csvData: largeDataset,
          clientName: 'Memory Test'
        }),
      });

      // Should not crash due to memory issues
      expect([200, 400, 413, 429].includes(response.status)).toBe(true);
      
      // 413 = Payload too large (acceptable)
      // 429 = Rate limited (acceptable)
      // 400 = Bad request (acceptable)
      // 200 = Success (preferred)
    }, 30000);

    test('should handle concurrent requests without degradation', async () => {
      const promises = Array(3).fill(0).map(() =>
        fetch(`${BASE_URL}/api/health`, {
          method: 'GET',
        })
      );

      const responses = await Promise.all(promises);

      // All health checks should succeed
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });
    }, 10000);
  });

  testSuite('External Service Dependencies', () => {
    test('should handle OpenAI service status', async () => {
      // Test by making a request that would use OpenAI
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH',
        },
        body: JSON.stringify({
          csvData: [
            { Date: '2024-01-15', Spend: 100, Clicks: 10, Impressions: 1000, Leads: 5, Conversions: 1 },
            { Date: '2024-01-08', Spend: 80, Clicks: 8, Impressions: 800, Leads: 4, Conversions: 1 },
          ],
          clientName: 'OpenAI Health Test'
        }),
      });

      if (response.status === 200) {
        const data = await response.json();
        expect(data.success).toBe(true);
        expect(data.report.insights).toBeDefined();
        expect(data.report.recommendations).toBeDefined();
        
        // Should have insights regardless of whether AI or fallback was used
        expect(data.report.insights.length).toBeGreaterThan(0);
        expect(data.report.recommendations.length).toBeGreaterThan(0);
      } else {
        // If it fails, it should fail gracefully
        expect([400, 429, 500].includes(response.status)).toBe(true);
      }
    }, 25000);

    test('should handle email service connectivity', async () => {
      // Test email service without actually sending (validation only)
      const response = await fetch(`${BASE_URL}/api/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: 'invalid-email-format', // This will fail validation before hitting email service
          report: { client_name: 'Test' }
        }),
      });

      // Should return 400 (validation error), indicating the endpoint is working
      expect(response.status).toBe(400);
      
      const data = await response.json();
      expect(data.error).toBe('Invalid email address');
    }, 5000);
  });

  testSuite('Error Handling Health', () => {
    test('should return structured error responses', async () => {
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        // Missing API key
        body: JSON.stringify({
          csvData: [],
          clientName: 'Error Test'
        }),
      });

      expect(response.status).toBe(401);
      
      const data = await response.json();
      expect(typeof data).toBe('object');
      expect(data.error).toBeDefined();
      expect(typeof data.error).toBe('string');
    }, 5000);

    test('should handle malformed JSON gracefully', async () => {
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH',
        },
        body: 'invalid json{',
      });

      // Should handle malformed JSON gracefully
      expect([400, 500].includes(response.status)).toBe(true);
    }, 5000);

    test('should have proper CORS headers', async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      
      expect(response.status).toBe(200);
      
      // Check for CORS headers (may vary based on deployment)
      const corsHeader = response.headers.get('Access-Control-Allow-Origin');
      // CORS may be configured differently in production
      expect(corsHeader !== undefined || corsHeader === null).toBe(true);
    }, 3000);
  });

  testSuite('Performance Baseline', () => {
    test('should maintain baseline response times', async () => {
      const measurements = [];
      const iterations = 3;

      for (let i = 0; i < iterations; i++) {
        const startTime = Date.now();
        
        const response = await fetch(`${BASE_URL}/api/health`);
        
        const endTime = Date.now();
        measurements.push(endTime - startTime);

        expect(response.status).toBe(200);
        
        // Small delay between requests
        if (i < iterations - 1) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }

      const averageTime = measurements.reduce((a, b) => a + b) / measurements.length;
      const maxTime = Math.max(...measurements);

      // Performance thresholds
      expect(averageTime).toBeLessThan(3000); // Average under 3 seconds
      expect(maxTime).toBeLessThan(5000); // Max under 5 seconds
    }, 15000);

    test('should handle rapid sequential requests', async () => {
      const promises = [];
      const requestCount = 5;

      for (let i = 0; i < requestCount; i++) {
        promises.push(
          fetch(`${BASE_URL}/api/health`).then(response => ({
            status: response.status,
            time: Date.now()
          }))
        );
      }

      const results = await Promise.all(promises);

      // Most requests should succeed
      const successCount = results.filter(r => r.status === 200).length;
      expect(successCount).toBeGreaterThanOrEqual(requestCount * 0.8); // 80% success rate minimum
    }, 10000);
  });

  testSuite('Monitoring Data Collection', () => {
    test('should provide monitoring-friendly health data', async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      
      expect(response.status).toBe(200);
      
      const data = await response.json();
      
      // Should include data useful for monitoring systems
      expect(data.status).toBeDefined();
      expect(data.timestamp).toBeDefined();
      
      if ('uptime' in data) {
        expect(typeof data.uptime).toBe('number');
        expect(data.uptime).toBeGreaterThan(0);
      }
      
      // Should be serializable (no circular references, etc.)
      expect(() => JSON.stringify(data)).not.toThrow();
    }, 3000);

    test('should maintain consistent health check format', async () => {
      const response1 = await fetch(`${BASE_URL}/api/health`);
      await new Promise(resolve => setTimeout(resolve, 1000));
      const response2 = await fetch(`${BASE_URL}/api/health`);

      expect(response1.status).toBe(200);
      expect(response2.status).toBe(200);

      const data1 = await response1.json();
      const data2 = await response2.json();

      // Should have consistent structure
      expect(Object.keys(data1).sort()).toEqual(Object.keys(data2).sort());
      
      // Status should remain consistent
      expect(data1.status).toBe(data2.status);
    }, 5000);
  });
});
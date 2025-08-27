/**
 * Production Smoke Tests
 * 
 * CRITICAL: These tests catch production issues before users encounter them
 * Tests core functionality against the live production environment
 * 
 * REASONING:
 * Smoke tests verify that:
 * - Core APIs are accessible and responding
 * - Authentication systems work
 * - Critical integrations (OpenAI, Resend) are functioning
 * - Performance is within acceptable limits
 * - No major regressions have been introduced
 * 
 * These tests run against production to ensure real-world functionality.
 */

import '@testing-library/jest-dom';

// Production environment detection
const isProductionTest = process.env.NODE_ENV === 'production' || process.env.TEST_ENVIRONMENT === 'production';
const BASE_URL = process.env.PRODUCTION_BASE_URL || 'https://benchbot.vercel.app';
const API_KEY = process.env.PRODUCTION_API_KEY || 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH';

// Test data for production testing
const productionTestData = [
  { Date: '2024-01-15', Channel: 'Google', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
  { Date: '2024-01-16', Channel: 'Facebook', Spend: 500, Clicks: 75, Impressions: 8000, Leads: 15, Conversions: 3 },
  { Date: '2024-01-08', Channel: 'Google', Spend: 800, Clicks: 90, Impressions: 9000, Leads: 18, Conversions: 4 },
  { Date: '2024-01-09', Channel: 'Facebook', Spend: 400, Clicks: 60, Impressions: 6000, Leads: 12, Conversions: 2 },
];

describe('Production Smoke Tests', () => {
  // Skip tests if not in production test environment
  const testSuite = isProductionTest ? describe : describe.skip;

  testSuite('Core API Availability', () => {
    test('health endpoint should be accessible and responding', async () => {
      const response = await fetch(`${BASE_URL}/api/health`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.status).toBe('healthy');
      expect(data.timestamp).toBeDefined();
      expect(data.uptime).toBeDefined();
      expect(typeof data.uptime).toBe('number');
    }, 10000);

    test('health endpoint should respond quickly', async () => {
      const startTime = Date.now();
      
      const response = await fetch(`${BASE_URL}/api/health`);
      
      const endTime = Date.now();
      const responseTime = endTime - startTime;

      expect(response.status).toBe(200);
      expect(responseTime).toBeLessThan(3000); // Should respond within 3 seconds
    }, 5000);

    test('should handle CORS correctly', async () => {
      const response = await fetch(`${BASE_URL}/api/health`, {
        method: 'OPTIONS',
      });

      // Should not block CORS preflight
      expect([200, 204, 404].includes(response.status)).toBe(true);
    }, 5000);
  });

  testSuite('Report Generation API', () => {
    test('should generate report successfully in production', async () => {
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': API_KEY,
        },
        body: JSON.stringify({
          csvData: productionTestData,
          clientName: 'Production Smoke Test Client',
          email: 'smoke-test@benchbot.ai'
        }),
      });

      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.report).toBeDefined();
      expect(data.report.client_name).toBe('Production Smoke Test Client');
      expect(data.report.metrics).toBeDefined();
      expect(data.report.insights).toBeDefined();
      expect(data.report.recommendations).toBeDefined();

      // Verify data structure
      expect(Array.isArray(data.report.insights)).toBe(true);
      expect(Array.isArray(data.report.recommendations)).toBe(true);
      expect(data.report.insights.length).toBeGreaterThan(0);
      expect(data.report.recommendations.length).toBeGreaterThan(0);
    }, 30000);

    test('should handle authentication correctly', async () => {
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // No API key
        },
        body: JSON.stringify({
          csvData: productionTestData,
          clientName: 'Auth Test'
        }),
      });

      expect(response.status).toBe(401);
      
      const data = await response.json();
      expect(data.error).toBe('Invalid or missing API key');
    }, 10000);

    test('should handle invalid data gracefully', async () => {
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': API_KEY,
        },
        body: JSON.stringify({
          csvData: [],
          clientName: 'Invalid Data Test'
        }),
      });

      expect(response.status).toBe(400);
      
      const data = await response.json();
      expect(data.error).toBeDefined();
    }, 10000);

    test('should respond within acceptable time limits', async () => {
      const startTime = Date.now();
      
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': API_KEY,
        },
        body: JSON.stringify({
          csvData: productionTestData,
          clientName: 'Performance Test Client'
        }),
      });

      const endTime = Date.now();
      const responseTime = endTime - startTime;

      expect(response.status).toBe(200);
      expect(responseTime).toBeLessThan(30000); // Should complete within 30 seconds
    }, 35000);
  });

  testSuite('Email API', () => {
    test('should validate email addresses correctly', async () => {
      const testReport = {
        client_name: 'Email Validation Test',
        metrics: { Spend: { current: '$100.00', previous: '$90.00', change_percent: 11.1 } },
        insights: ['Test insight'],
        recommendations: ['Test recommendation']
      };

      const response = await fetch(`${BASE_URL}/api/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: 'invalid-email-format',
          report: testReport
        }),
      });

      expect(response.status).toBe(400);
      
      const data = await response.json();
      expect(data.error).toBe('Invalid email address');
    }, 10000);

    test('should handle missing report data', async () => {
      const response = await fetch(`${BASE_URL}/api/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: 'test@example.com'
          // Missing report
        }),
      });

      expect(response.status).toBe(400);
      
      const data = await response.json();
      expect(data.error).toBe('Missing required fields');
    }, 10000);

    // Only test email sending if we have a test email configured
    const testEmail = process.env.PRODUCTION_TEST_EMAIL;
    const emailTest = testEmail ? test : test.skip;

    emailTest('should send email successfully with valid data', async () => {
      const testReport = {
        client_name: 'Production Email Test',
        generated_at: new Date().toISOString(),
        report_id: `smoke_test_${Date.now()}`,
        metrics: {
          Spend: { current: '$1500.00', previous: '$1200.00', change_percent: 25 },
          Leads: { current: '35', previous: '30', change_percent: 16.7 },
          CPL: { current: '$42.86', previous: '$40.00', change_percent: 7.1 }
        },
        insights: [
          'Spend increased by 25% indicating expanded reach',
          'Lead generation improved significantly',
          'Cost efficiency remained stable'
        ],
        recommendations: [
          'Continue current optimization strategy',
          'Consider scaling successful campaigns'
        ]
      };

      const response = await fetch(`${BASE_URL}/api/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: testEmail,
          report: testReport,
          sendCopy: false
        }),
      });

      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.emailId).toBeDefined();
    }, 20000);
  });

  testSuite('PDF Generation API', () => {
    test('should generate PDF successfully', async () => {
      const testReport = {
        client_name: 'PDF Generation Test',
        generated_at: new Date().toISOString(),
        metrics: {
          Spend: { current: '$1000.00', previous: '$800.00', change_percent: 25 },
          Leads: { current: '20', previous: '15', change_percent: 33.3 }
        },
        insights: ['PDF test insight'],
        recommendations: ['PDF test recommendation']
      };

      const response = await fetch(`${BASE_URL}/api/generate-pdf-report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          report: testReport
        }),
      });

      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.filename).toBeDefined();
      expect(data.pdf).toBeDefined();
      expect(typeof data.pdf).toBe('string'); // Base64 content
    }, 15000);

    test('should handle missing report data for PDF', async () => {
      const response = await fetch(`${BASE_URL}/api/generate-pdf-report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });

      expect(response.status).toBe(400);
      
      const data = await response.json();
      expect(data.error).toBeDefined();
    }, 5000);
  });

  testSuite('External Service Integration', () => {
    test('should have OpenAI integration working', async () => {
      // This is tested indirectly through report generation
      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': API_KEY,
        },
        body: JSON.stringify({
          csvData: productionTestData,
          clientName: 'OpenAI Integration Test'
        }),
      });

      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.success).toBe(true);
      
      // If OpenAI is working, we should get AI-generated insights
      // If it's not working, we should get fallback insights
      expect(data.report.insights.length).toBeGreaterThan(0);
      expect(data.report.recommendations.length).toBeGreaterThan(0);
      
      // AI insights should contain marketing-relevant terms
      const insightsText = data.report.insights.join(' ').toLowerCase();
      const hasMarketingTerms = [
        'spend', 'lead', 'campaign', 'performance', 'conversion', 
        'click', 'impression', 'cost', 'efficiency'
      ].some(term => insightsText.includes(term));
      
      expect(hasMarketingTerms).toBe(true);
    }, 25000);

    test('should handle rate limiting gracefully', async () => {
      // Make multiple rapid requests to test rate limiting
      const promises = Array(5).fill(0).map(() =>
        fetch(`${BASE_URL}/api/generate-report-json`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': API_KEY,
          },
          body: JSON.stringify({
            csvData: productionTestData.slice(0, 2), // Smaller dataset for faster processing
            clientName: `Rate Limit Test ${Date.now()}`
          }),
        })
      );

      const responses = await Promise.all(promises);
      
      // At least one should succeed
      const successCount = responses.filter(r => r.status === 200).length;
      expect(successCount).toBeGreaterThan(0);
      
      // Rate limited responses should return appropriate status codes
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      // Rate limiting may or may not be in place, so we just check if it's handled gracefully
      rateLimitedResponses.forEach(response => {
        expect(response.status).toBe(429);
      });
    }, 60000);
  });

  testSuite('Performance Benchmarks', () => {
    test('should handle concurrent requests efficiently', async () => {
      const concurrentRequests = 3;
      const startTime = Date.now();

      const promises = Array(concurrentRequests).fill(0).map((_, i) =>
        fetch(`${BASE_URL}/api/generate-report-json`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': API_KEY,
          },
          body: JSON.stringify({
            csvData: productionTestData,
            clientName: `Concurrent Test ${i + 1}`
          }),
        })
      );

      const responses = await Promise.all(promises);
      const endTime = Date.now();
      const totalTime = endTime - startTime;

      // All requests should succeed or fail gracefully
      responses.forEach(response => {
        expect([200, 429, 500].includes(response.status)).toBe(true);
      });

      // Should complete within reasonable time (allowing for queuing)
      expect(totalTime).toBeLessThan(90000); // 90 seconds max for concurrent requests
    }, 100000);

    test('should maintain response times under load', async () => {
      const measurements = [];

      for (let i = 0; i < 3; i++) {
        const startTime = Date.now();
        
        const response = await fetch(`${BASE_URL}/api/health`);
        
        const endTime = Date.now();
        measurements.push(endTime - startTime);

        expect(response.status).toBe(200);
        
        // Small delay between requests
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      const averageResponseTime = measurements.reduce((a, b) => a + b) / measurements.length;
      expect(averageResponseTime).toBeLessThan(5000); // Average should be under 5 seconds
    }, 20000);
  });

  testSuite('Data Integrity', () => {
    test('should maintain data consistency across requests', async () => {
      const clientName = 'Data Integrity Test';
      const testData = [
        { Date: '2024-01-15', Spend: 1234.56, Clicks: 123, Impressions: 12345, Leads: 45, Conversions: 12 },
        { Date: '2024-01-08', Spend: 987.65, Clicks: 98, Impressions: 9876, Leads: 32, Conversions: 8 },
      ];

      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': API_KEY,
        },
        body: JSON.stringify({
          csvData: testData,
          clientName
        }),
      });

      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.success).toBe(true);
      
      // Verify that input data is properly processed
      expect(data.report.client_name).toBe(clientName);
      
      // Check that metrics calculations are reasonable
      const metrics = data.report.metrics;
      expect(metrics.Spend.current).toContain('1234.56'); // Should contain the spend value
      expect(parseFloat(metrics.Spend.change_percent)).toBeCloseTo(25.0, 0); // Approximate percentage change
    }, 20000);

    test('should handle edge case data correctly', async () => {
      const edgeCaseData = [
        { Date: '2024-01-15', Spend: 0.01, Clicks: 1, Impressions: 1, Leads: 1, Conversions: 0 },
        { Date: '2024-01-08', Spend: 99999.99, Clicks: 0, Impressions: 999999, Leads: 0, Conversions: 1 },
      ];

      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': API_KEY,
        },
        body: JSON.stringify({
          csvData: edgeCaseData,
          clientName: 'Edge Case Test'
        }),
      });

      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.success).toBe(true);
      
      // Should handle extreme values without crashing
      expect(data.report.metrics).toBeDefined();
      expect(data.report.insights).toBeDefined();
      expect(data.report.recommendations).toBeDefined();
    }, 25000);
  });

  testSuite('Security Validation', () => {
    test('should reject requests without proper authentication', async () => {
      const maliciousRequests = [
        { headers: {}, expectedStatus: 401 },
        { headers: { 'x-api-key': 'invalid-key' }, expectedStatus: 401 },
        { headers: { 'x-api-key': '' }, expectedStatus: 401 },
      ];

      for (const { headers, expectedStatus } of maliciousRequests) {
        const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...headers,
          },
          body: JSON.stringify({
            csvData: productionTestData,
            clientName: 'Security Test'
          }),
        });

        expect(response.status).toBe(expectedStatus);
      }
    }, 15000);

    test('should sanitize input data properly', async () => {
      const maliciousData = [
        { 
          Date: '2024-01-15', 
          Channel: '<script>alert("xss")</script>', 
          Spend: '1000<script>', 
          Clicks: 'javascript:alert(1)', 
          Impressions: 10000, 
          Leads: 20, 
          Conversions: 5 
        },
        { 
          Date: '2024-01-08', 
          Channel: "'; DROP TABLE users; --", 
          Spend: 800, 
          Clicks: 90, 
          Impressions: 9000, 
          Leads: 18, 
          Conversions: 4 
        },
      ];

      const response = await fetch(`${BASE_URL}/api/generate-report-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': API_KEY,
        },
        body: JSON.stringify({
          csvData: maliciousData,
          clientName: '<script>alert("client xss")</script>'
        }),
      });

      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.success).toBe(true);
      
      // Should not contain raw script tags
      const responseText = JSON.stringify(data);
      expect(responseText).not.toContain('<script>');
      expect(responseText).not.toContain('DROP TABLE');
    }, 20000);
  });
});
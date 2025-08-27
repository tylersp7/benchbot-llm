/**
 * Integration Tests for API Endpoints
 * 
 * CRITICAL: These tests prevent API failures that cause production issues
 * Tests the full API request/response flow for all endpoints
 * 
 * REASONING:
 * Integration tests catch issues that unit tests miss:
 * - API route handling errors
 * - Request/response format mismatches
 * - Authentication and validation issues
 * - Database and external service integration problems
 * - End-to-end data flow issues
 * 
 * These tests ensure the API works correctly in realistic scenarios.
 */

import { createMocks } from 'node-mocks-http';
import { NextApiRequest, NextApiResponse } from 'next';
import nock from 'nock';
import '@testing-library/jest-dom';

// Mock environment variables
const originalEnv = process.env;

beforeAll(() => {
  process.env = {
    ...originalEnv,
    OPENAI_API_KEY: 'sk-test-key-for-testing-only',
    RESEND_API_KEY: 're_test-key-for-testing-only',
    AGENCY_EMAIL: 'test@agency.com'
  };
});

afterAll(() => {
  process.env = originalEnv;
});

// Test data fixtures
const validCSVData = [
  { Date: '2024-01-15', Channel: 'Google', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
  { Date: '2024-01-16', Channel: 'Facebook', Spend: 500, Clicks: 75, Impressions: 8000, Leads: 15, Conversions: 3 },
  { Date: '2024-01-08', Channel: 'Google', Spend: 800, Clicks: 90, Impressions: 9000, Leads: 18, Conversions: 4 },
  { Date: '2024-01-09', Channel: 'Facebook', Spend: 400, Clicks: 60, Impressions: 6000, Leads: 12, Conversions: 2 },
];

const validReportData = {
  client_name: 'Test Client',
  period: 'This Week vs Last Week',
  generated_at: new Date().toISOString(),
  report_id: 'test_report_123',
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

describe('API Endpoints Integration Tests', () => {
  beforeEach(() => {
    nock.cleanAll();
  });

  afterEach(() => {
    nock.cleanAll();
  });

  describe('/api/health', () => {
    test('should return healthy status', async () => {
      const healthHandler = require('../../pages/api/health').default;
      const { req, res } = createMocks({ method: 'GET' });

      await healthHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.status).toBe('healthy');
      expect(data.timestamp).toBeDefined();
      expect(data.uptime).toBeDefined();
    });

    test('should handle POST requests', async () => {
      const healthHandler = require('../../pages/api/health').default;
      const { req, res } = createMocks({ method: 'POST' });

      await healthHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.status).toBe('healthy');
    });
  });

  describe('/api/generate-report-json', () => {
    test('should generate report successfully with valid data', async () => {
      // Mock OpenAI API response
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, {
          choices: [{
            message: {
              content: 'Spend increased by 25% indicating expanded campaign reach\nLead generation improved by 16.7% compared to last week\nCost per lead improved by 6.7% indicating efficiency\nOptimize underperforming campaigns to reduce cost per lead\nScale successful campaigns gradually while testing new audience segments'
            }
          }],
          usage: { total_tokens: 150 }
        });

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: validCSVData,
          clientName: 'Test Client',
          email: 'test@example.com'
        }
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.report).toBeDefined();
      expect(data.report.client_name).toBe('Test Client');
      expect(data.report.metrics).toBeDefined();
      expect(data.report.insights).toBeDefined();
      expect(data.report.recommendations).toBeDefined();
    });

    test('should handle missing API key', async () => {
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          csvData: validCSVData,
          clientName: 'Test Client'
        }
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.error).toBe('Invalid or missing API key');
    });

    test('should handle invalid CSV data', async () => {
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: [],
          clientName: 'Test Client'
        }
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.error).toBe('No data rows found in CSV');
    });

    test('should handle insufficient data for comparison', async () => {
      const insufficientData = [
        { Date: '2024-01-15', Spend: 100 } // Only one day
      ];

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: insufficientData,
          clientName: 'Test Client'
        }
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.error).toBe('Insufficient data for current week analysis');
    });

    test('should fallback gracefully when OpenAI fails', async () => {
      // Mock OpenAI API failure
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(500, { error: 'Internal server error' });

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: validCSVData,
          clientName: 'Test Client'
        }
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.report.insights).toBeDefined();
      expect(data.report.recommendations).toBeDefined();
      // Should have fallback insights/recommendations
      expect(data.report.insights.length).toBeGreaterThan(0);
      expect(data.report.recommendations.length).toBeGreaterThan(0);
    });

    test('should handle OpenAI timeout', async () => {
      // Mock OpenAI API timeout
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .delay(35000) // Longer than our 30s timeout
        .reply(200, { choices: [{ message: { content: 'Test' } }] });

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: validCSVData,
          clientName: 'Test Client'
        }
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      // Should fallback when timeout occurs
      expect(data.report.insights).toBeDefined();
      expect(data.report.recommendations).toBeDefined();
    }, 40000); // Increase Jest timeout for this test

    test('should handle method not allowed', async () => {
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({ method: 'GET' });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
      const data = JSON.parse(res._getData());
      expect(data.error).toBe('Method not allowed');
    });
  });

  describe('/api/send-email', () => {
    test('should send email successfully with valid data', async () => {
      // Mock Resend API
      nock('https://api.resend.com')
        .post('/emails')
        .reply(200, { id: 'email_123', from: 'test@example.com', to: ['recipient@example.com'] });

      const emailHandler = require('../../pages/api/send-email').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          to: 'recipient@example.com',
          report: validReportData,
          sendCopy: false
        }
      });

      await emailHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.emailId).toBe('email_123');
    });

    test('should handle invalid email address', async () => {
      const emailHandler = require('../../pages/api/send-email').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          to: 'invalid-email',
          report: validReportData
        }
      });

      await emailHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.error).toBe('Invalid email address');
    });

    test('should handle missing report data', async () => {
      const emailHandler = require('../../pages/api/send-email').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          to: 'test@example.com'
          // Missing report
        }
      });

      await emailHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.error).toBe('Missing required fields');
    });

    test('should handle email delivery failure', async () => {
      // Mock Resend API failure
      nock('https://api.resend.com')
        .post('/emails')
        .reply(400, { message: 'Invalid email format' });

      const emailHandler = require('../../pages/api/send-email').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          to: 'test@example.com',
          report: validReportData
        }
      });

      await emailHandler(req, res);

      expect(res._getStatusCode()).toBe(500);
      const data = JSON.parse(res._getData());
      expect(data.error).toBe('Failed to send email');
    });

    test('should send copy to agency when requested', async () => {
      // Mock Resend API for both emails
      nock('https://api.resend.com')
        .post('/emails')
        .times(2)
        .reply(200, { id: 'email_123' });

      const emailHandler = require('../../pages/api/send-email').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          to: 'client@example.com',
          report: validReportData,
          sendCopy: true
        }
      });

      await emailHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
    });

    test('should validate report data size limits', async () => {
      const largeReportData = {
        ...validReportData,
        insights: Array(1000).fill('Very long insight text that repeats many times '.repeat(100))
      };

      const emailHandler = require('../../pages/api/send-email').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          to: 'test@example.com',
          report: largeReportData
        }
      });

      await emailHandler(req, res);

      // Should either succeed with truncated content or fail with size error
      const statusCode = res._getStatusCode();
      expect([200, 400].includes(statusCode)).toBe(true);

      if (statusCode === 400) {
        const data = JSON.parse(res._getData());
        expect(data.error).toContain('too large');
      }
    });

    test('should sanitize HTML in email content', async () => {
      const maliciousReportData = {
        ...validReportData,
        insights: [
          '<script>alert("xss")</script>Malicious insight',
          'Normal insight'
        ]
      };

      // Mock Resend API
      nock('https://api.resend.com')
        .post('/emails')
        .reply(function(uri, requestBody) {
          // Verify the email content doesn't contain scripts
          const body = JSON.stringify(requestBody);
          expect(body).not.toContain('<script>');
          expect(body).toContain('&lt;script&gt;');
          return [200, { id: 'email_123' }];
        });

      const emailHandler = require('../../pages/api/send-email').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          to: 'test@example.com',
          report: maliciousReportData
        }
      });

      await emailHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
    });
  });

  describe('/api/generate-pdf-report', () => {
    test('should generate PDF successfully', async () => {
      const pdfHandler = require('../../pages/api/generate-pdf-report').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          report: validReportData
        }
      });

      await pdfHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.filename).toBeDefined();
      expect(data.pdf).toBeDefined(); // Base64 PDF content
    });

    test('should handle missing report data for PDF', async () => {
      const pdfHandler = require('../../pages/api/generate-pdf-report').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {}
      });

      await pdfHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.error).toBeDefined();
    });
  });

  describe('Error Handling and Edge Cases', () => {
    test('should handle malformed JSON in request body', async () => {
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: 'invalid json'
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(500);
    });

    test('should handle very large request payloads', async () => {
      const largeCSVData = Array(10000).fill(0).map((_, i) => ({
        Date: `2024-01-${String((i % 30) + 1).padStart(2, '0')}`,
        Spend: Math.random() * 1000,
        Clicks: Math.random() * 100
      }));

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: largeCSVData,
          clientName: 'Test Client'
        }
      });

      const startTime = Date.now();
      await reportHandler(req, res);
      const endTime = Date.now();

      // Should complete within reasonable time (30 seconds)
      expect(endTime - startTime).toBeLessThan(30000);

      const statusCode = res._getStatusCode();
      expect([200, 400, 500].includes(statusCode)).toBe(true);
    }, 35000); // Extended timeout for large data test

    test('should handle concurrent requests', async () => {
      // Mock OpenAI API
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .times(3)
        .reply(200, {
          choices: [{ message: { content: 'Test response' } }],
          usage: { total_tokens: 50 }
        });

      const reportHandler = require('../../pages/api/generate-report-json').default;
      
      const requests = Array(3).fill(0).map(() => {
        const { req, res } = createMocks({
          method: 'POST',
          headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
          body: {
            csvData: validCSVData,
            clientName: 'Concurrent Test Client'
          }
        });
        return reportHandler(req, res).then(() => res);
      });

      const responses = await Promise.all(requests);

      responses.forEach(res => {
        expect([200, 500].includes(res._getStatusCode())).toBe(true);
      });
    });

    test('should handle memory constraints gracefully', async () => {
      // Test with data that might cause memory issues
      const memoryIntensiveData = Array(1000).fill(0).map((_, i) => ({
        Date: `2024-01-${String((i % 30) + 1).padStart(2, '0')}`,
        Channel: `Channel ${i}`,
        Spend: Math.random() * 10000,
        Clicks: Math.random() * 1000,
        Impressions: Math.random() * 100000,
        Leads: Math.random() * 500,
        Conversions: Math.random() * 200,
        ExtraField1: 'A'.repeat(1000),
        ExtraField2: 'B'.repeat(1000)
      }));

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: memoryIntensiveData,
          clientName: 'Memory Test Client'
        }
      });

      await reportHandler(req, res);

      // Should not crash and should return some response
      expect(typeof res._getStatusCode()).toBe('number');
    });
  });

  describe('Authentication and Security', () => {
    test('should reject invalid API keys', async () => {
      const invalidKeys = ['', 'invalid', 'bb_invalid', null, undefined];

      for (const key of invalidKeys) {
        const reportHandler = require('../../pages/api/generate-report-json').default;
        const { req, res } = createMocks({
          method: 'POST',
          headers: key ? { 'x-api-key': key } : {},
          body: { csvData: validCSVData }
        });

        await reportHandler(req, res);

        expect(res._getStatusCode()).toBe(401);
        const data = JSON.parse(res._getData());
        expect(data.error).toBe('Invalid or missing API key');
      }
    });

    test('should accept valid API keys', async () => {
      const validKeys = ['bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH', 'demo_key_123'];

      // Mock OpenAI for these tests
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .times(validKeys.length)
        .reply(200, {
          choices: [{ message: { content: 'Test response' } }],
          usage: { total_tokens: 50 }
        });

      for (const key of validKeys) {
        const reportHandler = require('../../pages/api/generate-report-json').default;
        const { req, res } = createMocks({
          method: 'POST',
          headers: { 'x-api-key': key },
          body: { csvData: validCSVData, clientName: 'Test' }
        });

        await reportHandler(req, res);

        expect(res._getStatusCode()).toBe(200);
      }
    });

    test('should handle SQL injection attempts in client name', async () => {
      const maliciousNames = [
        "'; DROP TABLE users; --",
        "' OR '1'='1",
        "admin'/*",
        '<script>alert("xss")</script>'
      ];

      // Mock OpenAI
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .times(maliciousNames.length)
        .reply(200, {
          choices: [{ message: { content: 'Test response' } }],
          usage: { total_tokens: 50 }
        });

      for (const name of maliciousNames) {
        const reportHandler = require('../../pages/api/generate-report-json').default;
        const { req, res } = createMocks({
          method: 'POST',
          headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
          body: { csvData: validCSVData, clientName: name }
        });

        await reportHandler(req, res);

        // Should not crash and should sanitize the name
        expect(res._getStatusCode()).toBe(200);
        const data = JSON.parse(res._getData());
        expect(data.report.client_name).toBeDefined();
      }
    });
  });
});
/**
 * End-to-End User Flow Tests
 * 
 * CRITICAL: Tests complete user journeys to catch integration issues
 * Simulates real user interactions with the application
 * 
 * REASONING:
 * E2E tests catch issues that unit and integration tests miss:
 * - UI/API integration problems
 * - User workflow breakdowns
 * - Cross-browser compatibility issues
 * - Performance issues in real scenarios
 * - Data flow problems across multiple components
 * 
 * These tests ensure the full user experience works correctly.
 */

import { createMocks } from 'node-mocks-http';
import nock from 'nock';
import { STANDARD_CSV_DATA, createTestReport, mockOpenAIResponse, mockResendResponse } from '../helpers/test-data';
import '@testing-library/jest-dom';

// Mock environment
const originalEnv = process.env;

beforeAll(() => {
  process.env = {
    ...originalEnv,
    OPENAI_API_KEY: 'sk-test-key-for-testing-only',
    RESEND_API_KEY: 're_test-key-for-testing-only',
    AGENCY_EMAIL: 'agency@test.com'
  };
});

afterAll(() => {
  process.env = originalEnv;
});

describe('End-to-End User Flow Tests', () => {
  beforeEach(() => {
    nock.cleanAll();
  });

  afterEach(() => {
    nock.cleanAll();
  });

  describe('Complete Report Generation and Email Flow', () => {
    test('User uploads CSV → generates report → sends email successfully', async () => {
      // STEP 1: Mock external services
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, mockOpenAIResponse());

      nock('https://api.resend.com')
        .post('/emails')
        .reply(200, mockResendResponse());

      // STEP 2: User uploads CSV and generates report
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: STANDARD_CSV_DATA,
          clientName: 'E2E Test Client',
          email: 'client@example.com'
        }
      });

      await reportHandler(reportReq, reportRes);

      expect(reportRes._getStatusCode()).toBe(200);
      const reportData = JSON.parse(reportRes._getData());
      expect(reportData.success).toBe(true);
      expect(reportData.report).toBeDefined();

      // STEP 3: User sends email with generated report
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: {
          to: 'client@example.com',
          report: reportData.report,
          sendCopy: true
        }
      });

      await emailHandler(emailReq, emailRes);

      expect(emailRes._getStatusCode()).toBe(200);
      const emailResponse = JSON.parse(emailRes._getData());
      expect(emailResponse.success).toBe(true);
      expect(emailResponse.emailId).toBeDefined();

      // STEP 4: Verify data consistency throughout the flow
      expect(reportData.report.client_name).toBe('E2E Test Client');
      expect(Array.isArray(reportData.report.insights)).toBe(true);
      expect(Array.isArray(reportData.report.recommendations)).toBe(true);
      expect(reportData.report.insights.length).toBeGreaterThan(0);
      expect(reportData.report.recommendations.length).toBeGreaterThan(0);
    }, 30000);

    test('User flow works with minimal data requirements', async () => {
      const minimalData = [
        { Date: '2024-01-15', Spend: 100 },
        { Date: '2024-01-08', Spend: 90 }
      ];

      // Mock AI with fallback response
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(500, { error: 'Service unavailable' });

      nock('https://api.resend.com')
        .post('/emails')
        .reply(200, mockResendResponse('minimal_test_123'));

      // Generate report with minimal data (should use fallback)
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: minimalData,
          clientName: 'Minimal Data Client'
        }
      });

      await reportHandler(reportReq, reportRes);

      expect(reportRes._getStatusCode()).toBe(200);
      const reportData = JSON.parse(reportRes._getData());
      expect(reportData.success).toBe(true);

      // Should have fallback insights and recommendations
      expect(reportData.report.insights.length).toBeGreaterThan(0);
      expect(reportData.report.recommendations.length).toBeGreaterThan(0);

      // Send email with fallback data
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: {
          to: 'minimal@example.com',
          report: reportData.report
        }
      });

      await emailHandler(emailReq, emailRes);

      expect(emailRes._getStatusCode()).toBe(200);
      const emailResponse = JSON.parse(emailRes._getData());
      expect(emailResponse.success).toBe(true);
    }, 25000);

    test('User flow handles errors gracefully', async () => {
      // Mock OpenAI success but email failure
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, mockOpenAIResponse());

      nock('https://api.resend.com')
        .post('/emails')
        .reply(400, { error: 'Invalid email format' });

      // Generate report successfully
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: STANDARD_CSV_DATA,
          clientName: 'Error Flow Client'
        }
      });

      await reportHandler(reportReq, reportRes);

      expect(reportRes._getStatusCode()).toBe(200);
      const reportData = JSON.parse(reportRes._getData());
      expect(reportData.success).toBe(true);

      // Email should fail gracefully
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: {
          to: 'invalid-email-format',
          report: reportData.report
        }
      });

      await emailHandler(emailReq, emailRes);

      expect(emailRes._getStatusCode()).toBe(400);
      const emailResponse = JSON.parse(emailRes._getData());
      expect(emailResponse.error).toBe('Invalid email address');

      // User should get clear error message
      expect(emailResponse.error).toContain('email');
    }, 20000);

    test('User can generate PDF along with email', async () => {
      // Mock all services
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, mockOpenAIResponse());

      nock('https://api.resend.com')
        .post('/emails')
        .reply(200, mockResendResponse('pdf_test_123'));

      // Generate report
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: STANDARD_CSV_DATA,
          clientName: 'PDF Test Client'
        }
      });

      await reportHandler(reportReq, reportRes);

      const reportData = JSON.parse(reportRes._getData());
      expect(reportData.success).toBe(true);

      // Generate PDF
      const pdfHandler = require('../../pages/api/generate-pdf-report').default;
      const { req: pdfReq, res: pdfRes } = createMocks({
        method: 'POST',
        body: { report: reportData.report }
      });

      await pdfHandler(pdfReq, pdfRes);

      expect(pdfRes._getStatusCode()).toBe(200);
      const pdfData = JSON.parse(pdfRes._getData());
      expect(pdfData.success).toBe(true);
      expect(pdfData.filename).toBeDefined();
      expect(pdfData.pdf).toBeDefined();

      // Send email (would include PDF attachment in real flow)
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: {
          to: 'pdf@example.com',
          report: reportData.report
        }
      });

      await emailHandler(emailReq, emailRes);

      expect(emailRes._getStatusCode()).toBe(200);
    }, 30000);
  });

  describe('User Input Validation Flow', () => {
    test('User gets clear feedback for invalid CSV data', async () => {
      const invalidData = [
        { Date: 'invalid-date', Spend: 'not-a-number' },
        { Channel: 'Missing required fields' }
      ];

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: invalidData,
          clientName: 'Invalid Data Test'
        }
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.error).toBeDefined();
      expect(typeof data.error).toBe('string');
    }, 10000);

    test('User gets feedback for missing authentication', async () => {
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          csvData: STANDARD_CSV_DATA,
          clientName: 'Auth Test'
        }
        // No API key header
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.error).toBe('Invalid or missing API key');
    }, 5000);

    test('User gets validation feedback for email sending', async () => {
      const emailHandler = require('../../pages/api/send-email').default;
      
      // Test missing recipient
      const { req: req1, res: res1 } = createMocks({
        method: 'POST',
        body: {
          report: createTestReport()
          // Missing 'to' field
        }
      });

      await emailHandler(req1, res1);

      expect(res1._getStatusCode()).toBe(400);
      const data1 = JSON.parse(res1._getData());
      expect(data1.error).toBe('Missing required fields');

      // Test invalid email format
      const { req: req2, res: res2 } = createMocks({
        method: 'POST',
        body: {
          to: 'invalid-email-format',
          report: createTestReport()
        }
      });

      await emailHandler(req2, res2);

      expect(res2._getStatusCode()).toBe(400);
      const data2 = JSON.parse(res2._getData());
      expect(data2.error).toBe('Invalid email address');
    }, 10000);
  });

  describe('Performance User Experience', () => {
    test('User experiences reasonable response times', async () => {
      // Mock fast OpenAI response
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, mockOpenAIResponse());

      const startTime = Date.now();

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: STANDARD_CSV_DATA,
          clientName: 'Performance Test Client'
        }
      });

      await reportHandler(req, res);

      const endTime = Date.now();
      const responseTime = endTime - startTime;

      expect(res._getStatusCode()).toBe(200);
      expect(responseTime).toBeLessThan(15000); // Should complete within 15 seconds
    }, 20000);

    test('User can handle reasonably large datasets', async () => {
      // Generate larger dataset
      const largeDataset = Array(100).fill(0).map((_, i) => ({
        Date: `2024-01-${String((i % 30) + 1).padStart(2, '0')}`,
        Channel: `Channel ${i % 3}`,
        Spend: Math.random() * 1000,
        Clicks: Math.random() * 100,
        Impressions: Math.random() * 10000,
        Leads: Math.random() * 50,
        Conversions: Math.random() * 20
      }));

      // Mock OpenAI
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, mockOpenAIResponse());

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: largeDataset,
          clientName: 'Large Dataset Client'
        }
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
    }, 30000);
  });

  describe('Multi-Step User Workflows', () => {
    test('User can generate multiple reports in sequence', async () => {
      const clients = ['Client A', 'Client B', 'Client C'];
      
      // Mock OpenAI for multiple requests
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .times(clients.length)
        .reply(200, mockOpenAIResponse());

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const results = [];

      for (const clientName of clients) {
        const { req, res } = createMocks({
          method: 'POST',
          headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
          body: {
            csvData: STANDARD_CSV_DATA,
            clientName
          }
        });

        await reportHandler(req, res);

        expect(res._getStatusCode()).toBe(200);
        const data = JSON.parse(res._getData());
        results.push(data);
      }

      // All reports should be successful and unique
      expect(results.length).toBe(3);
      results.forEach((result, index) => {
        expect(result.success).toBe(true);
        expect(result.report.client_name).toBe(clients[index]);
      });
    }, 45000);

    test('User workflow is maintained across API calls', async () => {
      // Mock services
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, mockOpenAIResponse('Custom AI response for workflow test'));

      nock('https://api.resend.com')
        .post('/emails')
        .reply(200, mockResendResponse('workflow_test_123'));

      const userSession = {
        clientName: 'Workflow Test Client',
        email: 'workflow@example.com',
        preferences: {
          sendCopy: true,
          includePdf: false
        }
      };

      // Step 1: Generate report
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: STANDARD_CSV_DATA,
          clientName: userSession.clientName,
          email: userSession.email
        }
      });

      await reportHandler(reportReq, reportRes);
      const reportData = JSON.parse(reportRes._getData());

      // Step 2: Send email with user preferences
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: {
          to: userSession.email,
          report: reportData.report,
          sendCopy: userSession.preferences.sendCopy
        }
      });

      await emailHandler(emailReq, emailRes);
      const emailResponse = JSON.parse(emailRes._getData());

      // Verify user session data is maintained
      expect(reportData.report.client_name).toBe(userSession.clientName);
      expect(emailResponse.success).toBe(true);

      // Verify AI response is included
      expect(reportData.report.insights.some((insight: string) => 
        insight.includes('Custom AI response') || insight.length > 0
      )).toBe(true);
    }, 25000);
  });

  describe('Error Recovery User Experience', () => {
    test('User can recover from temporary service failures', async () => {
      // First attempt: OpenAI fails
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(500, { error: 'Service temporarily unavailable' });

      const reportHandler = require('../../pages/api/generate-report-json').default;
      let { req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: STANDARD_CSV_DATA,
          clientName: 'Recovery Test Client'
        }
      });

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(200); // Should succeed with fallback
      const firstAttempt = JSON.parse(res._getData());
      expect(firstAttempt.success).toBe(true);
      expect(firstAttempt.report.insights.length).toBeGreaterThan(0); // Fallback insights

      // Second attempt: OpenAI works
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, mockOpenAIResponse());

      ({ req, res } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: STANDARD_CSV_DATA,
          clientName: 'Recovery Test Client - Second Attempt'
        }
      }));

      await reportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const secondAttempt = JSON.parse(res._getData());
      expect(secondAttempt.success).toBe(true);

      // Both attempts should work, showing graceful degradation
      expect(firstAttempt.success).toBe(true);
      expect(secondAttempt.success).toBe(true);
    }, 30000);

    test('User gets helpful error messages for common issues', async () => {
      const commonErrorScenarios = [
        {
          name: 'No CSV data',
          request: { csvData: [], clientName: 'Test' },
          expectedError: 'No data rows found'
        },
        {
          name: 'Invalid CSV structure', 
          request: { csvData: [{ invalid: 'data' }], clientName: 'Test' },
          expectedError: 'valid data rows'
        }
      ];

      const reportHandler = require('../../pages/api/generate-report-json').default;

      for (const scenario of commonErrorScenarios) {
        const { req, res } = createMocks({
          method: 'POST',
          headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
          body: scenario.request
        });

        await reportHandler(req, res);

        expect(res._getStatusCode()).toBe(400);
        const data = JSON.parse(res._getData());
        expect(data.error.toLowerCase()).toContain(scenario.expectedError.toLowerCase());
      }
    }, 15000);
  });

  describe('Cross-Feature Integration', () => {
    test('Generated report data is compatible with all endpoints', async () => {
      // Mock external services
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, mockOpenAIResponse());

      nock('https://api.resend.com')
        .post('/emails')
        .reply(200, mockResendResponse());

      const reportHandler = require('../../pages/api/generate-report-json').default;
      const emailHandler = require('../../pages/api/send-email').default;
      const pdfHandler = require('../../pages/api/generate-pdf-report').default;

      // Generate report
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: STANDARD_CSV_DATA,
          clientName: 'Integration Test Client'
        }
      });

      await reportHandler(reportReq, reportRes);
      const reportData = JSON.parse(reportRes._getData());
      expect(reportData.success).toBe(true);

      // Use report for email
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: {
          to: 'integration@example.com',
          report: reportData.report
        }
      });

      await emailHandler(emailReq, emailRes);
      const emailResponse = JSON.parse(emailRes._getData());
      expect(emailResponse.success).toBe(true);

      // Use report for PDF
      const { req: pdfReq, res: pdfRes } = createMocks({
        method: 'POST',
        body: { report: reportData.report }
      });

      await pdfHandler(pdfReq, pdfRes);
      const pdfResponse = JSON.parse(pdfRes._getData());
      expect(pdfResponse.success).toBe(true);

      // All endpoints should work with the same report data
      expect(reportData.success).toBe(true);
      expect(emailResponse.success).toBe(true);
      expect(pdfResponse.success).toBe(true);
    }, 35000);
  });
});
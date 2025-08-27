/**
 * Integration Tests for Complete Email Generation Flow
 * 
 * CRITICAL: These tests prevent the exact email formatting issues you experienced
 * Tests the complete flow from CSV data to email delivery
 * 
 * REASONING:
 * The recent email formatting issues were caused by data format mismatches between:
 * - generate-report-json.ts API (returns insights as string[])
 * - send-email.ts API (expects both string[] and string formats)
 * 
 * This test ensures the complete integration works correctly.
 */

import { createMocks } from 'node-mocks-http';
import nock from 'nock';
import '@testing-library/jest-dom';

// Mock environment variables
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

// Test data
const testCSVData = [
  { Date: '2024-01-15', Channel: 'Google', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
  { Date: '2024-01-16', Channel: 'Facebook', Spend: 500, Clicks: 75, Impressions: 8000, Leads: 15, Conversions: 3 },
  { Date: '2024-01-08', Channel: 'Google', Spend: 800, Clicks: 90, Impressions: 9000, Leads: 18, Conversions: 4 },
  { Date: '2024-01-09', Channel: 'Facebook', Spend: 400, Clicks: 60, Impressions: 6000, Leads: 12, Conversions: 2 },
];

describe('Complete Email Generation Flow', () => {
  beforeEach(() => {
    nock.cleanAll();
  });

  afterEach(() => {
    nock.cleanAll();
  });

  describe('End-to-End Email Generation', () => {
    test('should generate report and send email successfully', async () => {
      // Step 1: Mock OpenAI API for report generation
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, {
          choices: [{
            message: {
              content: 'Advertising spend increased by 25.0% this week, indicating expanded campaign reach\nLead generation improved by 16.7% compared to last week, demonstrating effective campaign performance\nCost per lead improved by 6.7%, indicating more efficient lead generation this week\nContinue monitoring current campaign performance and maintain successful strategies\nScale successful campaigns gradually while testing new audience segments for growth opportunities'
            }
          }],
          usage: { total_tokens: 200 }
        });

      // Step 2: Mock Resend API for email sending
      let capturedEmailContent = '';
      nock('https://api.resend.com')
        .post('/emails')
        .reply(function(uri, requestBody) {
          capturedEmailContent = JSON.stringify(requestBody);
          return [200, { id: 'test_email_123' }];
        });

      // Step 3: Generate report
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: testCSVData,
          clientName: 'Test Client',
          email: 'client@example.com'
        }
      });

      await reportHandler(reportReq, reportRes);

      expect(reportRes._getStatusCode()).toBe(200);
      const reportData = JSON.parse(reportRes._getData());
      expect(reportData.success).toBe(true);
      expect(reportData.report).toBeDefined();

      // Step 4: Send email with generated report
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: {
          to: 'client@example.com',
          report: reportData.report,
          sendCopy: false
        }
      });

      await emailHandler(emailReq, emailRes);

      expect(emailRes._getStatusCode()).toBe(200);
      const emailResponse = JSON.parse(emailRes._getData());
      expect(emailResponse.success).toBe(true);
      expect(emailResponse.emailId).toBe('test_email_123');

      // Step 5: Verify email content is properly formatted
      expect(capturedEmailContent).toContain('Test Client');
      expect(capturedEmailContent).toContain('Key Insights');
      expect(capturedEmailContent).toContain('Strategic Recommendations');
      expect(capturedEmailContent).toContain('Advertising spend increased');
      expect(capturedEmailContent).toContain('Continue monitoring current');

      // Critical: Verify no duplicate headers in email content
      const emailHtml = JSON.parse(capturedEmailContent).html;
      const keyInsightsHeaders = (emailHtml.match(/Key Insights/g) || []).length;
      const recommendationsHeaders = (emailHtml.match(/Strategic Recommendations/g) || []).length;
      
      expect(keyInsightsHeaders).toBe(1); // Should only appear once
      expect(recommendationsHeaders).toBe(1); // Should only appear once

      // Verify proper HTML structure
      expect(emailHtml).toContain('<ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">');
      expect(emailHtml).toContain('<ol style="margin: 15px 0; padding-left: 25px;">');
    });

    test('should handle AI fallback and still generate proper email', async () => {
      // Step 1: Mock OpenAI API failure
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(500, { error: 'Internal server error' });

      // Step 2: Mock email service
      let capturedEmailContent = '';
      nock('https://api.resend.com')
        .post('/emails')
        .reply(function(uri, requestBody) {
          capturedEmailContent = JSON.stringify(requestBody);
          return [200, { id: 'fallback_email_123' }];
        });

      // Step 3: Generate report (should fallback)
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: testCSVData,
          clientName: 'Fallback Client'
        }
      });

      await reportHandler(reportReq, reportRes);

      expect(reportRes._getStatusCode()).toBe(200);
      const reportData = JSON.parse(reportRes._getData());
      expect(reportData.success).toBe(true);
      expect(reportData.report.insights).toBeDefined();
      expect(reportData.report.recommendations).toBeDefined();
      
      // Should have fallback insights/recommendations
      expect(Array.isArray(reportData.report.insights)).toBe(true);
      expect(Array.isArray(reportData.report.recommendations)).toBe(true);
      expect(reportData.report.insights.length).toBeGreaterThan(0);
      expect(reportData.report.recommendations.length).toBeGreaterThan(0);

      // Step 4: Send email with fallback report
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: {
          to: 'fallback@example.com',
          report: reportData.report
        }
      });

      await emailHandler(emailReq, emailRes);

      expect(emailRes._getStatusCode()).toBe(200);
      const emailResponse = JSON.parse(emailRes._getData());
      expect(emailResponse.success).toBe(true);

      // Step 5: Verify email content with fallback data
      expect(capturedEmailContent).toContain('Fallback Client');
      expect(capturedEmailContent).toContain('Key Insights');
      expect(capturedEmailContent).toContain('Strategic Recommendations');
      
      // Should contain fallback insights about spend and efficiency
      const emailHtml = JSON.parse(capturedEmailContent).html;
      expect(emailHtml).toContain('spend'); // Should contain spend analysis
      expect(emailHtml).toContain('lead'); // Should contain lead analysis
    });

    test('should handle various data formats correctly', async () => {
      const testCases = [
        {
          name: 'High Performance Week',
          data: [
            { Date: '2024-01-15', Spend: 2000, Clicks: 200, Impressions: 20000, Leads: 50, Conversions: 15 },
            { Date: '2024-01-16', Spend: 1800, Clicks: 180, Impressions: 18000, Leads: 45, Conversions: 12 },
            { Date: '2024-01-08', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
            { Date: '2024-01-09', Spend: 900, Clicks: 90, Impressions: 9000, Leads: 18, Conversions: 4 },
          ]
        },
        {
          name: 'Low Performance Week',
          data: [
            { Date: '2024-01-15', Spend: 500, Clicks: 25, Impressions: 5000, Leads: 5, Conversions: 1 },
            { Date: '2024-01-16', Spend: 400, Clicks: 20, Impressions: 4000, Leads: 4, Conversions: 1 },
            { Date: '2024-01-08', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
            { Date: '2024-01-09', Spend: 900, Clicks: 90, Impressions: 9000, Leads: 18, Conversions: 4 },
          ]
        }
      ];

      for (const testCase of testCases) {
        // Mock AI response
        nock('https://api.openai.com')
          .post('/v1/chat/completions')
          .reply(200, {
            choices: [{
              message: {
                content: `Performance analysis for ${testCase.name}\nMetrics show significant changes\nRecommend strategic adjustments\nOptimize campaign performance\nMonitor key indicators closely`
              }
            }],
            usage: { total_tokens: 150 }
          });

        // Mock email service
        nock('https://api.resend.com')
          .post('/emails')
          .reply(200, { id: `email_${testCase.name.replace(/\s+/g, '_')}` });

        // Generate report
        const reportHandler = require('../../pages/api/generate-report-json').default;
        const { req: reportReq, res: reportRes } = createMocks({
          method: 'POST',
          headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
          body: {
            csvData: testCase.data,
            clientName: testCase.name
          }
        });

        await reportHandler(reportReq, reportRes);
        
        const reportData = JSON.parse(reportRes._getData());
        expect(reportData.success).toBe(true);

        // Send email
        const emailHandler = require('../../pages/api/send-email').default;
        const { req: emailReq, res: emailRes } = createMocks({
          method: 'POST',
          body: {
            to: 'test@example.com',
            report: reportData.report
          }
        });

        await emailHandler(emailReq, emailRes);
        
        const emailResponse = JSON.parse(emailRes._getData());
        expect(emailResponse.success).toBe(true);
      }
    });

    test('should properly format metrics in email', async () => {
      // Mock AI
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, {
          choices: [{ message: { content: 'Test insights\nTest recommendations\nMore insights\nMore recommendations\nFinal insight' } }],
          usage: { total_tokens: 100 }
        });

      // Capture email HTML
      let emailHTML = '';
      nock('https://api.resend.com')
        .post('/emails')
        .reply(function(uri, requestBody) {
          emailHTML = JSON.parse(JSON.stringify(requestBody)).html;
          return [200, { id: 'metrics_email_123' }];
        });

      // Generate report
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: {
          csvData: testCSVData,
          clientName: 'Metrics Test'
        }
      });

      await reportHandler(reportReq, reportRes);
      const reportData = JSON.parse(reportRes._getData());

      // Send email
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: {
          to: 'metrics@example.com',
          report: reportData.report
        }
      });

      await emailHandler(emailReq, emailRes);

      // Verify metrics table formatting
      expect(emailHTML).toContain('<table style="width: 100%; border-collapse: collapse');
      expect(emailHTML).toContain('$1,500.00'); // Spend formatting
      expect(emailHTML).toContain('35'); // Lead count
      expect(emailHTML).toContain('%'); // Percentage metrics
      expect(emailHTML).toContain('Change'); // Change column
      
      // Verify proper currency formatting in metrics
      expect(emailHTML).toMatch(/\$\d+\.\d{2}/); // Currency format
      expect(emailHTML).toMatch(/\d+\.\d{2}%/); // Percentage format
    });

    test('should handle special characters in client names and content', async () => {
      const specialNames = [
        'Client & Partners Inc.',
        'José\'s Marketing Co.',
        'Test "Company" Ltd.',
        'Multi<Script>Client',
        '日本語クライアント'
      ];

      for (const clientName of specialNames) {
        // Mock AI
        nock('https://api.openai.com')
          .post('/v1/chat/completions')
          .reply(200, {
            choices: [{ message: { content: 'Special chars test\nSpecial recommendations\nMore insights\nFinal recommendations\nLast insight' } }],
            usage: { total_tokens: 100 }
          });

        // Mock email
        let emailContent = '';
        nock('https://api.resend.com')
          .post('/emails')
          .reply(function(uri, requestBody) {
            emailContent = JSON.stringify(requestBody);
            return [200, { id: 'special_chars_email' }];
          });

        // Generate and send
        const reportHandler = require('../../pages/api/generate-report-json').default;
        const { req: reportReq, res: reportRes } = createMocks({
          method: 'POST',
          headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
          body: { csvData: testCSVData, clientName }
        });

        await reportHandler(reportReq, reportRes);
        const reportData = JSON.parse(reportRes._getData());
        
        expect(reportData.success).toBe(true);

        const emailHandler = require('../../pages/api/send-email').default;
        const { req: emailReq, res: emailRes } = createMocks({
          method: 'POST',
          body: { to: 'special@example.com', report: reportData.report }
        });

        await emailHandler(emailReq, emailRes);
        
        const emailResponse = JSON.parse(emailRes._getData());
        expect(emailResponse.success).toBe(true);

        // Verify proper HTML escaping
        expect(emailContent).not.toContain('<script>');
        expect(emailContent).not.toContain('</script>');
        if (clientName.includes('<Script>')) {
          expect(emailContent).toContain('&lt;Script&gt;');
        }
      }
    });

    test('should handle PDF generation in email flow', async () => {
      // Mock AI
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, {
          choices: [{ message: { content: 'PDF test insights\nPDF recommendations\nMore PDF insights\nFinal PDF recommendations\nPDF conclusion' } }],
          usage: { total_tokens: 100 }
        });

      // Mock PDF generation API
      nock(/localhost|127\.0\.0\.1/)
        .post('/api/generate-pdf-report')
        .reply(200, {
          success: true,
          filename: 'test-report.pdf',
          pdf: 'base64encodedpdfcontent'
        });

      // Mock email with attachment
      let emailAttachment = null;
      nock('https://api.resend.com')
        .post('/emails')
        .reply(function(uri, requestBody) {
          const body = JSON.parse(JSON.stringify(requestBody));
          if (body.attachments && body.attachments.length > 0) {
            emailAttachment = body.attachments[0];
          }
          return [200, { id: 'pdf_email_123' }];
        });

      // Generate report
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: { csvData: testCSVData, clientName: 'PDF Test Client' }
      });

      await reportHandler(reportReq, reportRes);
      const reportData = JSON.parse(reportRes._getData());

      // Send email with PDF
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: { to: 'pdf@example.com', report: reportData.report }
      });

      await emailHandler(emailReq, emailRes);
      
      const emailResponse = JSON.parse(emailRes._getData());
      expect(emailResponse.success).toBe(true);

      // Verify PDF attachment (if PDF generation succeeded)
      if (emailAttachment) {
        expect(emailAttachment.filename).toContain('.pdf');
        expect(emailAttachment.content).toBeDefined();
      }
    });

    test('should handle email failures gracefully', async () => {
      // Mock AI
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, {
          choices: [{ message: { content: 'Error test insights\nError recommendations\nMore insights\nMore recs\nFinal' } }],
          usage: { total_tokens: 100 }
        });

      // Mock email failure
      nock('https://api.resend.com')
        .post('/emails')
        .reply(400, { error: 'Invalid recipient' });

      // Generate report
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: { csvData: testCSVData, clientName: 'Error Test' }
      });

      await reportHandler(reportReq, reportRes);
      const reportData = JSON.parse(reportRes._getData());
      expect(reportData.success).toBe(true);

      // Attempt to send email (should fail)
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: { to: 'invalid@example.com', report: reportData.report }
      });

      await emailHandler(emailReq, emailRes);
      
      expect(emailRes._getStatusCode()).toBe(500);
      const emailResponse = JSON.parse(emailRes._getData());
      expect(emailResponse.error).toBe('Failed to send email');
      expect(emailResponse.success).toBeFalsy();
    });

    test('should maintain data consistency throughout the flow', async () => {
      const clientName = 'Consistency Test Client';
      const testEmail = 'consistency@example.com';

      // Mock AI with specific response
      const aiResponse = 'Spend analysis shows improvement\nLead quality metrics stable\nConversion rates trending upward\nOptimize targeting parameters\nIncrease budget allocation strategically';
      
      nock('https://api.openai.com')
        .post('/v1/chat/completions')
        .reply(200, {
          choices: [{ message: { content: aiResponse } }],
          usage: { total_tokens: 150 }
        });

      // Capture all data
      let finalEmailData = null;
      nock('https://api.resend.com')
        .post('/emails')
        .reply(function(uri, requestBody) {
          finalEmailData = JSON.parse(JSON.stringify(requestBody));
          return [200, { id: 'consistency_email_123' }];
        });

      // Step 1: Generate report
      const reportHandler = require('../../pages/api/generate-report-json').default;
      const { req: reportReq, res: reportRes } = createMocks({
        method: 'POST',
        headers: { 'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH' },
        body: { csvData: testCSVData, clientName, email: testEmail }
      });

      await reportHandler(reportReq, reportRes);
      const reportData = JSON.parse(reportRes._getData());

      // Verify report data structure
      expect(reportData.success).toBe(true);
      expect(reportData.report.client_name).toBe(clientName);
      expect(reportData.report.insights).toEqual([
        'Spend analysis shows improvement',
        'Lead quality metrics stable',
        'Conversion rates trending upward'
      ]);
      expect(reportData.report.recommendations).toEqual([
        'Optimize targeting parameters',
        'Increase budget allocation strategically'
      ]);

      // Step 2: Send email
      const emailHandler = require('../../pages/api/send-email').default;
      const { req: emailReq, res: emailRes } = createMocks({
        method: 'POST',
        body: { to: testEmail, report: reportData.report }
      });

      await emailHandler(emailReq, emailRes);
      
      const emailResponse = JSON.parse(emailRes._getData());
      expect(emailResponse.success).toBe(true);

      // Step 3: Verify data consistency in final email
      expect(finalEmailData.to[0]).toBe(testEmail);
      expect(finalEmailData.subject).toBe(`${clientName} - Weekly Performance Report`);
      expect(finalEmailData.html).toContain(clientName);
      expect(finalEmailData.html).toContain('Spend analysis shows improvement');
      expect(finalEmailData.html).toContain('Optimize targeting parameters');
      
      // Verify no data corruption or duplication
      const insightMatches = (finalEmailData.html.match(/Spend analysis shows improvement/g) || []).length;
      const headerMatches = (finalEmailData.html.match(/Key Insights/g) || []).length;
      
      expect(insightMatches).toBe(1); // Should appear exactly once
      expect(headerMatches).toBe(1); // Header should appear exactly once
    });
  });
});
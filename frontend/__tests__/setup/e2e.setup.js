/**
 * End-to-End Test Setup
 *
 * Configuration for E2E tests that cover complete user workflows
 * from CSV upload to email delivery
 */

const nock = require("nock");

// Set test environment
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "ERROR";

// Test environment variables
process.env.OPENAI_API_KEY = "test-openai-key-e2e";
process.env.RESEND_API_KEY = "re_test_resend_key_e2e";
process.env.AGENCY_EMAIL = "agency-e2e@test.com";

// Extended timeout for E2E tests
jest.setTimeout(60000);

// Mock external services for E2E testing
beforeAll(() => {
  // Mock OpenAI API with more realistic responses
  nock("https://api.openai.com")
    .persist()
    .post("/v1/chat/completions")
    .reply((uri, requestBody) => {
      // Simulate processing time
      const delay = Math.random() * 2000 + 1000; // 1-3 seconds

      return new Promise(resolve => {
        setTimeout(() => {
          resolve([
            200,
            {
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      executive_summary:
                        "AI-generated executive summary based on the provided data showing strong performance trends across key metrics.",
                      insights: [
                        "Campaign performance has improved significantly with optimized targeting strategies",
                        "Cost efficiency gains observed through automated bid management implementations",
                        "Conversion tracking improvements leading to better attribution and ROI measurement",
                      ],
                      recommendations: [
                        "Scale successful campaigns by increasing daily budgets by 20-30%",
                        "Implement A/B testing for ad creative variations to maintain performance",
                        "Expand targeting to similar audiences while monitoring cost per acquisition",
                        "Set up automated rules for budget redistribution based on performance",
                      ],
                    }),
                  },
                },
              ],
              usage: {
                prompt_tokens: 200 + Math.floor(Math.random() * 100),
                completion_tokens: 150 + Math.floor(Math.random() * 50),
                total_tokens: 350 + Math.floor(Math.random() * 150),
              },
            },
          ]);
        }, delay);
      });
    });

  // Mock Resend API with realistic responses
  nock("https://api.resend.com")
    .persist()
    .post("/emails")
    .reply((uri, requestBody) => {
      const body = JSON.parse(requestBody);

      // Simulate email processing time
      const delay = Math.random() * 3000 + 2000; // 2-5 seconds

      return new Promise(resolve => {
        setTimeout(() => {
          resolve([
            200,
            {
              id: `e2e_email_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
              from: body.from,
              to: body.to,
              subject: body.subject,
              created_at: new Date().toISOString(),
              html: body.html ? "included" : undefined,
              attachments: body.attachments ? body.attachments.length : 0,
            },
          ]);
        }, delay);
      });
    });
});

// Clean up after each test
afterEach(() => {
  // Clear any pending interceptors but don't remove them
  nock.cleanAll();

  // Re-establish the persistent mocks
  nock("https://api.openai.com")
    .persist()
    .post("/v1/chat/completions")
    .reply(200, {
      choices: [
        {
          message: {
            content: JSON.stringify({
              executive_summary: "Test AI response",
              insights: ["Test insight"],
              recommendations: ["Test recommendation"],
            }),
          },
        },
      ],
      usage: { total_tokens: 400 },
    });

  nock("https://api.resend.com").persist().post("/emails").reply(200, {
    id: "test-email-id",
    created_at: new Date().toISOString(),
  });
});

// E2E test utilities
global.e2eUtils = {
  // Create comprehensive test scenario
  createE2EScenario: (name, options = {}) => ({
    name,
    csvData: options.csvData || [
      ["Date", "Spend", "Impressions", "Clicks", "Leads", "Conversions"],
      ["2023-12-20", "1000", "20000", "400", "40", "20"],
      ["2023-12-21", "1100", "22000", "440", "44", "22"],
      ["2023-12-22", "1200", "24000", "480", "48", "24"],
    ],
    emailRequest: {
      to: options.email || "e2e-test@example.com",
      clientName: options.clientName || `E2E Test Client - ${name}`,
      sendCopy: options.sendCopy || false,
    },
    expectedDuration: options.expectedDuration || 30000, // 30 seconds
    shouldGeneratePDF: options.shouldGeneratePDF !== false,
    shouldCallOpenAI: options.shouldCallOpenAI !== false,
  }),

  // Performance thresholds for E2E tests
  performanceThresholds: {
    csvProcessing: 5000, // 5 seconds for CSV processing
    aiGeneration: 10000, // 10 seconds for AI content generation
    pdfGeneration: 8000, // 8 seconds for PDF generation
    emailSending: 15000, // 15 seconds for email delivery
    totalWorkflow: 45000, // 45 seconds for complete workflow
  },

  // Validate complete workflow response
  validateWorkflowResponse: response => {
    expect(response).toMatchObject({
      success: true,
      message: expect.any(String),
      emailId: expect.stringMatching(/^e2e_email_\d+_[a-z0-9]+$/),
      hasPdfAttachment: expect.any(Boolean),
      processingTime: expect.any(Number),
      stages: expect.objectContaining({
        dataProcessing: expect.any(Number),
        aiGeneration: expect.any(Number),
        pdfGeneration: expect.any(Number),
        emailDelivery: expect.any(Number),
      }),
    });
  },

  // Create test CSV data with various scenarios
  createTestCSVData: (scenario = "normal") => {
    const baseData = [
      [
        "Date",
        "Campaign",
        "Spend",
        "Impressions",
        "Clicks",
        "Leads",
        "Conversions",
        "CTR",
        "CVR",
        "CPL",
        "CPA",
      ],
    ];

    switch (scenario) {
      case "growth":
        return baseData.concat([
          [
            "2023-12-01",
            "Campaign A",
            "800",
            "16000",
            "320",
            "32",
            "16",
            "2.0",
            "5.0",
            "25.00",
            "50.00",
          ],
          [
            "2023-12-02",
            "Campaign A",
            "900",
            "18000",
            "360",
            "36",
            "18",
            "2.0",
            "5.0",
            "25.00",
            "50.00",
          ],
          [
            "2023-12-03",
            "Campaign A",
            "1000",
            "20000",
            "400",
            "40",
            "20",
            "2.0",
            "5.0",
            "25.00",
            "50.00",
          ],
        ]);

      case "decline":
        return baseData.concat([
          [
            "2023-12-01",
            "Campaign B",
            "1200",
            "24000",
            "480",
            "48",
            "24",
            "2.0",
            "5.0",
            "25.00",
            "50.00",
          ],
          [
            "2023-12-02",
            "Campaign B",
            "1000",
            "20000",
            "400",
            "40",
            "20",
            "2.0",
            "5.0",
            "25.00",
            "50.00",
          ],
          [
            "2023-12-03",
            "Campaign B",
            "800",
            "16000",
            "320",
            "32",
            "16",
            "2.0",
            "5.0",
            "25.00",
            "50.00",
          ],
        ]);

      case "mixed":
        return baseData.concat([
          [
            "2023-12-01",
            "Campaign C",
            "1000",
            "20000",
            "300",
            "30",
            "15",
            "1.5",
            "5.0",
            "33.33",
            "66.67",
          ],
          [
            "2023-12-02",
            "Campaign C",
            "1100",
            "22000",
            "440",
            "35",
            "20",
            "2.0",
            "4.5",
            "31.43",
            "55.00",
          ],
          [
            "2023-12-03",
            "Campaign C",
            "1200",
            "24000",
            "480",
            "40",
            "25",
            "2.0",
            "5.2",
            "30.00",
            "48.00",
          ],
        ]);

      case "with-nulls":
        return baseData.concat([
          [
            "2023-12-01",
            "Campaign D",
            "1000",
            "",
            "400",
            "40",
            "20",
            "",
            "5.0",
            "25.00",
            "50.00",
          ],
          [
            "2023-12-02",
            "Campaign D",
            "",
            "20000",
            "380",
            "38",
            "",
            "1.9",
            "",
            "26.32",
            "",
          ],
          [
            "2023-12-03",
            "Campaign D",
            "1200",
            "24000",
            "480",
            "",
            "24",
            "2.0",
            "5.0",
            "",
            "50.00",
          ],
        ]);

      default: // 'normal'
        return baseData.concat([
          [
            "2023-12-01",
            "Campaign Normal",
            "1000",
            "20000",
            "400",
            "40",
            "20",
            "2.0",
            "5.0",
            "25.00",
            "50.00",
          ],
          [
            "2023-12-02",
            "Campaign Normal",
            "1050",
            "21000",
            "420",
            "42",
            "21",
            "2.0",
            "5.0",
            "25.00",
            "50.00",
          ],
          [
            "2023-12-03",
            "Campaign Normal",
            "1100",
            "22000",
            "440",
            "44",
            "22",
            "2.0",
            "5.0",
            "25.00",
            "50.00",
          ],
        ]);
    }
  },

  // Simulate user workflow delays
  simulateUserDelay: async (min = 500, max = 2000) => {
    const delay = Math.random() * (max - min) + min;
    await new Promise(resolve => setTimeout(resolve, delay));
  },

  // Validate email content structure
  validateEmailStructure: emailHtml => {
    expect(emailHtml).toContain("Weekly Performance Report");
    expect(emailHtml).toContain("Executive Summary");
    expect(emailHtml).toContain("Key Performance Metrics");
    expect(emailHtml).toContain("Key Insights");
    expect(emailHtml).toContain("Strategic Recommendations");
    expect(emailHtml).toContain("Generated with");
    expect(emailHtml).not.toContain("<script>"); // Security check
    expect(emailHtml).not.toContain("undefined"); // No undefined values
    expect(emailHtml).not.toContain("NaN"); // No NaN values
  },

  // Mock file upload simulation
  simulateFileUpload: csvData => {
    const csvContent = csvData.map(row => row.join(",")).join("\\n");
    const file = new Blob([csvContent], { type: "text/csv" });
    file.name = "test-data.csv";
    return file;
  },

  // Performance monitoring for E2E tests
  createPerformanceMonitor: () => {
    const stages = {};
    let totalStart = Date.now();

    return {
      markStage: stageName => {
        stages[stageName] = Date.now();
      },

      getStageDuration: (stageName, previousStage) => {
        const endTime = stages[stageName];
        const startTime = previousStage ? stages[previousStage] : totalStart;
        return endTime - startTime;
      },

      getTotalDuration: () => {
        const latestStage = Math.max(...Object.values(stages));
        return latestStage - totalStart;
      },

      getAllDurations: () => {
        const stageNames = Object.keys(stages);
        const durations = {};

        stageNames.forEach((stage, index) => {
          const prevStage = index > 0 ? stageNames[index - 1] : null;
          durations[stage] = prevStage
            ? stages[stage] - stages[prevStage]
            : stages[stage] - totalStart;
        });

        durations.total = this.getTotalDuration();
        return durations;
      },
    };
  },
};

// Cleanup
afterAll(() => {
  nock.cleanAll();
  nock.restore();
});

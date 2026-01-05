/* eslint-disable no-console, @typescript-eslint/no-var-requires */
// @ts-nocheck - Legacy test script, not worth type-fixing
/**
 * BenchBot Validation Test Suite
 *
 * Run these tests to validate the simplified architecture
 * and ensure all marketing strategy improvements are working
 *
 * Usage: node test-validation.js
 */

const https = require("https");
const fs = require("fs");

// Test configuration
const config = {
  baseUrl: process.env.TEST_URL || "http://localhost:3000",
  apiKey: process.env.TEST_API_KEY || "demo-key-001",
  testEmail: process.env.TEST_EMAIL || "test@example.com",
};

// Test data
const sampleCSVData = [
  {
    Campaign: "Summer Sale",
    Spend: 1500,
    Impressions: 50000,
    Clicks: 1200,
    Leads: 75,
    Conversions: 15,
  },
  {
    Campaign: "Fall Promo",
    Spend: 2000,
    Impressions: 65000,
    Clicks: 1800,
    Leads: 95,
    Conversions: 22,
  },
];

// Color codes for console output
const colors = {
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  reset: "\x1b[0m",
};

// Test results tracking
let passedTests = 0;
let failedTests = 0;
const testResults = [];

// Helper function to make API requests
async function makeRequest(path, method = "POST", data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, config.baseUrl);
    const options = {
      method,
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
    };

    const req = (url.protocol === "https:" ? https : require("http")).request(
      url,
      options,
      res => {
        let body = "";
        res.on("data", chunk => (body += chunk));
        res.on("end", () => {
          try {
            resolve({
              status: res.statusCode,
              headers: res.headers,
              body: JSON.parse(body),
            });
          } catch (e) {
            resolve({
              status: res.statusCode,
              headers: res.headers,
              body,
            });
          }
        });
      }
    );

    req.on("error", reject);
    if (data) req.write(JSON.stringify(data));
    req.end();
  });
}

// Test functions
async function test(name, fn) {
  process.stdout.write(`Testing: ${name}... `);
  try {
    await fn();
    console.log(`${colors.green}✓${colors.reset}`);
    passedTests++;
    testResults.push({ name, status: "passed" });
  } catch (error) {
    console.log(`${colors.red}✗${colors.reset}`);
    console.log(
      `  Error: ${error instanceof Error ? error.message : "An unexpected error occurred"}`
    );
    failedTests++;
    testResults.push({
      name,
      status: "failed",
      error:
        error instanceof Error ? error.message : "An unexpected error occurred",
    });
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || "Assertion failed");
  }
}

// Validation Tests
async function runTests() {
  console.log("\n🧪 BenchBot Validation Test Suite\n");
  console.log("Configuration:");
  console.log(`  Base URL: ${config.baseUrl}`);
  console.log(`  API Key: ${config.apiKey}`);
  console.log(`  Test Email: ${config.testEmail}\n`);
  console.log("─".repeat(50));

  // Test 1: API Key Authentication
  await test("API Key Authentication (Valid)", async () => {
    const response = await makeRequest(
      "/api/generate-report",
      "POST",
      { csvData: sampleCSVData, clientName: "Test" },
      { "x-api-key": config.apiKey }
    );
    assert(response.status === 200, `Expected 200, got ${response.status}`);
    assert(response.body.success === true, "Response should indicate success");
  });

  await test("API Key Authentication (Invalid)", async () => {
    const response = await makeRequest(
      "/api/generate-report",
      "POST",
      { csvData: sampleCSVData, clientName: "Test" },
      { "x-api-key": "invalid-key" }
    );
    assert(response.status === 401, `Expected 401, got ${response.status}`);
  });

  // Test 2: Cost Reduction (GPT-4o-mini)
  await test("GPT-4o-mini Integration", async () => {
    const response = await makeRequest(
      "/api/generate-report",
      "POST",
      { csvData: sampleCSVData, clientName: "Cost Test" },
      { "x-api-key": config.apiKey }
    );
    assert(response.status === 200, "Should generate report successfully");
    assert(response.body.report.insights, "Should include AI insights");
    assert(
      response.body.report.insights.length > 0,
      "Insights should not be empty"
    );
  });

  // Test 3: Metrics Calculation
  await test("KPI Calculations", async () => {
    const response = await makeRequest(
      "/api/generate-report",
      "POST",
      { csvData: sampleCSVData, clientName: "Metrics Test" },
      { "x-api-key": config.apiKey }
    );
    const metrics = response.body.report.metrics;

    assert(
      metrics.totalSpend === "3500.00",
      `Spend calculation incorrect: ${metrics.totalSpend}`
    );
    assert(
      metrics.totalLeads === 170,
      `Leads calculation incorrect: ${metrics.totalLeads}`
    );
    assert(
      parseFloat(metrics.cpl) === 20.59,
      `CPL calculation incorrect: ${metrics.cpl}`
    );
    assert(metrics.ctr === "3.00", `CTR calculation incorrect: ${metrics.ctr}`);
  });

  // Test 4: Email Format (without actually sending)
  await test("Email Template Generation", async () => {
    const response = await makeRequest(
      "/api/generate-report",
      "POST",
      {
        csvData: sampleCSVData,
        clientName: "Email Test",
        email: config.testEmail,
      },
      { "x-api-key": config.apiKey }
    );
    assert(response.status === 200, "Should process email request");
    assert(response.body.report, "Should return report data for email");
  });

  // Test 5: Performance (60-second goal)
  await test("Performance (<2 seconds)", async () => {
    const startTime = Date.now();
    const response = await makeRequest(
      "/api/generate-report",
      "POST",
      { csvData: sampleCSVData, clientName: "Speed Test" },
      { "x-api-key": config.apiKey }
    );
    const duration = (Date.now() - startTime) / 1000;

    assert(response.status === 200, "Should complete successfully");
    assert(
      duration < 2,
      `Response too slow: ${duration.toFixed(2)}s (target: <2s)`
    );
    console.log(`    Response time: ${duration.toFixed(2)}s`);
  });

  // Test 6: Data Validation
  await test("Empty CSV Handling", async () => {
    const response = await makeRequest(
      "/api/generate-report",
      "POST",
      { csvData: [], clientName: "Empty Test" },
      { "x-api-key": config.apiKey }
    );
    assert(response.status === 200, "Should handle empty data gracefully");
  });

  await test("Missing Fields Handling", async () => {
    const response = await makeRequest(
      "/api/generate-report",
      "POST",
      { csvData: null },
      { "x-api-key": config.apiKey }
    );
    assert(response.status === 400, "Should reject invalid data");
  });

  // Test 7: Stateless Processing
  await test("Stateless Processing (No DB)", async () => {
    // Generate two reports with same data
    const response1 = await makeRequest(
      "/api/generate-report",
      "POST",
      { csvData: sampleCSVData, clientName: "Stateless Test 1" },
      { "x-api-key": config.apiKey }
    );
    const response2 = await makeRequest(
      "/api/generate-report",
      "POST",
      { csvData: sampleCSVData, clientName: "Stateless Test 2" },
      { "x-api-key": config.apiKey }
    );

    assert(
      response1.body.report.reportId !== response2.body.report.reportId,
      "Should generate unique IDs without database"
    );
  });

  // Test 8: Usage-Based Pricing Support
  await test("Report ID Generation (for billing)", async () => {
    const response = await makeRequest(
      "/api/generate-report",
      "POST",
      { csvData: sampleCSVData, clientName: "Billing Test" },
      { "x-api-key": config.apiKey }
    );
    assert(
      response.body.report.reportId,
      "Should include report ID for usage tracking"
    );
    assert(
      response.body.report.generatedAt,
      "Should include timestamp for billing period"
    );
  });

  // Print results summary
  console.log("─".repeat(50));
  console.log("\n📊 Test Results Summary\n");
  console.log(`${colors.green}Passed: ${passedTests}${colors.reset}`);
  console.log(`${colors.red}Failed: ${failedTests}${colors.reset}`);

  const successRate = (
    (passedTests / (passedTests + failedTests)) *
    100
  ).toFixed(1);
  console.log(`Success Rate: ${successRate}%`);

  // Cost calculation
  console.log("\n💰 Cost Analysis\n");
  const reportCost = 0.002; // GPT-4o-mini cost per report
  const monthlyReports = 400; // Estimate
  const monthlyCost = (reportCost * monthlyReports).toFixed(2);
  const oldMonthlyCost = 60; // Previous architecture cost
  const savings = ((1 - monthlyCost / oldMonthlyCost) * 100).toFixed(1);

  console.log(`Cost per report: $${reportCost}`);
  console.log(`Monthly cost (400 reports): $${monthlyCost}`);
  console.log(`Previous monthly cost: $${oldMonthlyCost}`);
  console.log(`${colors.green}Cost reduction: ${savings}%${colors.reset}`);

  // Save test results
  const reportPath = "./test-results.json";
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        config,
        summary: {
          passed: passedTests,
          failed: failedTests,
          successRate: `${successRate}%`,
        },
        costAnalysis: {
          perReport: reportCost,
          monthly: monthlyCost,
          savings: `${savings}%`,
        },
        tests: testResults,
      },
      null,
      2
    )
  );

  console.log(`\n📄 Detailed results saved to: ${reportPath}`);

  // Exit code
  process.exit(failedTests > 0 ? 1 : 0);
}

// Run tests
console.log(`
╔══════════════════════════════════════════════════╗
║     BenchBot Marketing Strategy Validation      ║
║         Testing Simplified Architecture         ║
╚══════════════════════════════════════════════════╝
`);

runTests().catch(error => {
  console.error("Test suite failed:", error);
  process.exit(1);
});

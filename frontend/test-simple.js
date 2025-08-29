/**
 * Simple Test for BenchBot Simplified Architecture
 * Tests basic functionality without requiring OpenAI API key
 */

const http = require("http");

async function testBasicAPI() {
  const testData = {
    csvData: [
      {
        Spend: 1000,
        Leads: 50,
        Clicks: 200,
        Impressions: 10000,
        Conversions: 10,
      },
    ],
    clientName: "Test Client",
  };

  const postData = JSON.stringify(testData);

  const options = {
    hostname: "localhost",
    port: 3000,
    path: "/api/generate-report",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": "demo-key-001",
      "Content-Length": Buffer.byteLength(postData),
    },
  };

  return new Promise((resolve, reject) => {
    const req = http.request(options, res => {
      let body = "";
      res.on("data", chunk => (body += chunk));
      res.on("end", () => {
        resolve({
          status: res.statusCode,
          body: JSON.parse(body),
        });
      });
    });

    req.on("error", reject);
    req.write(postData);
    req.end();
  });
}

async function runTest() {
  console.log("🧪 Testing BenchBot Simplified API...\n");

  try {
    const response = await testBasicAPI();

    console.log(`Status: ${response.status}`);
    console.log("Response body:");
    console.log(JSON.stringify(response.body, null, 2));

    if (response.status === 200) {
      console.log("\n✅ API is working correctly!");

      // Test metrics calculation
      const metrics = response.body.report?.metrics;
      if (metrics) {
        console.log("\n📊 Metrics calculated:");
        console.log(`- Total Spend: $${metrics.totalSpend}`);
        console.log(`- Total Leads: ${metrics.totalLeads}`);
        console.log(`- CPL: $${metrics.cpl}`);
        console.log(`- CTR: ${metrics.ctr}%`);
      }
    } else {
      console.log("\n❌ API returned error status");
    }
  } catch (error) {
    console.error("❌ Test failed:", error.message);
  }
}

runTest();
